"""The only module that writes SQL.

Status changes are compare-and-swap (``UPDATE ... WHERE status = ?``) and
written together with their audit row, so a double-tapped button or a second
process cannot apply the same action twice.
"""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

from ..models import AdCampaignDraft, CandidateProduct, CreativePack, Qualification, Status, StoreDraft

SCHEMA = """
CREATE TABLE IF NOT EXISTS products (
    product_id        TEXT PRIMARY KEY,
    data              TEXT NOT NULL,
    status            TEXT NOT NULL CHECK (status IN ('NEW','APPROVED','SKIPPED','DRAFT_READY','LIVE_PAUSED')),
    status_reason     TEXT NOT NULL DEFAULT '',
    launch_claimed_at TEXT,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scores (
    product_id TEXT PRIMARY KEY REFERENCES products(product_id),
    passed     INTEGER NOT NULL,
    score      INTEGER,
    data       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS store_drafts (
    product_id TEXT PRIMARY KEY REFERENCES products(product_id),
    data       TEXT NOT NULL,
    refs       TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS creative_packs (
    product_id TEXT PRIMARY KEY REFERENCES products(product_id),
    data       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ad_drafts (
    product_id   TEXT PRIMARY KEY REFERENCES products(product_id),
    data         TEXT NOT NULL,
    refs         TEXT NOT NULL DEFAULT '{}',
    pause_reason TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
    product_id TEXT NOT NULL REFERENCES products(product_id),
    kind       TEXT NOT NULL,
    channel    TEXT NOT NULL,
    sent_at    TEXT NOT NULL,
    PRIMARY KEY (product_id, kind, channel)
);
CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    at         TEXT NOT NULL,
    product_id TEXT,
    actor      TEXT NOT NULL,
    action     TEXT NOT NULL,
    detail     TEXT NOT NULL DEFAULT ''
);
"""

# A claim older than this belongs to a process that died mid-launch.
CLAIM_TIMEOUT = timedelta(minutes=10)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass(frozen=True)
class ProductRecord:
    product: CandidateProduct
    status: Status
    status_reason: str
    qualification: Qualification


class Storage:
    def __init__(self, path: Path | str) -> None:
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(path, timeout=10, isolation_level=None)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA foreign_keys = ON")
        self._db.executescript(SCHEMA)

    def close(self) -> None:
        self._db.close()

    @contextmanager
    def _transaction(self) -> Iterator[None]:
        self._db.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self._db.execute("ROLLBACK")
            raise
        self._db.execute("COMMIT")

    # --- products ---------------------------------------------------------

    def add_product(self, product: CandidateProduct, verdict: Qualification) -> bool:
        """Store a newly seen product. Returns False if the id was already known."""
        status = Status.NEW if verdict.passed else Status.SKIPPED
        reason = "Waiting for approval" if verdict.passed else "; ".join(verdict.reasons)
        now = _now()
        with self._transaction():
            cursor = self._db.execute(
                "INSERT OR IGNORE INTO products (product_id, data, status, status_reason, created_at, updated_at)"
                " VALUES (?,?,?,?,?,?)",
                (product.product_id, product.model_dump_json(), status, reason, now, now),
            )
            if cursor.rowcount == 0:
                return False
            self._db.execute(
                "INSERT INTO scores (product_id, passed, score, data) VALUES (?,?,?,?)",
                (
                    product.product_id,
                    verdict.passed,
                    verdict.score.score if verdict.score else None,
                    verdict.model_dump_json(),
                ),
            )
            action = "qualified" if verdict.passed else "filtered_out"
            self._audit(product.product_id, "system", action, reason)
        return True

    def get(self, product_id: str) -> ProductRecord | None:
        found = self._records("WHERE p.product_id = ?", (product_id,))
        return found[0] if found else None

    def list_products(self, status: Status | None = None) -> list[ProductRecord]:
        """Best score first; filtered-out products last."""
        return self._records("WHERE p.status = ?", (status,)) if status else self._records("", ())

    def _records(self, where: str, params: tuple) -> list[ProductRecord]:
        rows = self._db.execute(
            "SELECT p.*, s.data AS verdict FROM products p JOIN scores s USING (product_id) "
            f"{where} ORDER BY s.score IS NULL, s.score DESC, p.product_id",
            params,
        )
        return [
            ProductRecord(
                CandidateProduct.model_validate_json(r["data"]),
                Status(r["status"]),
                r["status_reason"],
                Qualification.model_validate_json(r["verdict"]),
            )
            for r in rows
        ]

    def transition(self, product_id: str, old: Status, new: Status, *, actor: str, reason: str) -> bool:
        """Move ``old`` -> ``new``. Returns False if the product was not in ``old``."""
        with self._transaction():
            return self._transition(product_id, old, new, actor, reason)

    def _transition(self, product_id: str, old: Status, new: Status, actor: str, reason: str) -> bool:
        cursor = self._db.execute(
            "UPDATE products SET status=?, status_reason=?, launch_claimed_at=NULL, updated_at=?"
            " WHERE product_id=? AND status=?",
            (new, reason, _now(), product_id, old),
        )
        if cursor.rowcount == 0:
            return False
        self._audit(product_id, actor, f"{old}->{new}", reason)
        return True

    # --- drafts -----------------------------------------------------------

    def save_drafts(self, store: StoreDraft, creative: CreativePack, ads: AdCampaignDraft) -> bool:
        """Save all three drafts and move APPROVED -> DRAFT_READY, or do nothing."""
        pid = store.product_id
        with self._transaction():
            if not self._transition(pid, Status.APPROVED, Status.DRAFT_READY, "system", "Drafts generated"):
                return False
            for table, draft in (("store_drafts", store), ("creative_packs", creative), ("ad_drafts", ads)):
                self._db.execute(
                    f"INSERT INTO {table} (product_id, data) VALUES (?,?)", (pid, draft.model_dump_json())
                )
        return True

    def _draft(self, table: str, product_id: str) -> str | None:
        row = self._db.execute(f"SELECT data FROM {table} WHERE product_id=?", (product_id,)).fetchone()
        return row["data"] if row else None

    def get_store_draft(self, product_id: str) -> StoreDraft | None:
        raw = self._draft("store_drafts", product_id)
        return StoreDraft.model_validate_json(raw) if raw else None

    def get_creative_pack(self, product_id: str) -> CreativePack | None:
        raw = self._draft("creative_packs", product_id)
        return CreativePack.model_validate_json(raw) if raw else None

    def get_ad_draft(self, product_id: str) -> AdCampaignDraft | None:
        raw = self._draft("ad_drafts", product_id)
        return AdCampaignDraft.model_validate_json(raw) if raw else None

    # External ids, saved as each remote object is created so that a retry
    # after a partial failure resumes instead of duplicating.

    def get_refs(self, kind: str, product_id: str) -> dict[str, Any]:
        row = self._db.execute(f"SELECT refs FROM {self._refs_table(kind)} WHERE product_id=?", (product_id,)).fetchone()
        return json.loads(row["refs"]) if row else {}

    def save_refs(self, kind: str, product_id: str, refs: dict[str, Any]) -> None:
        self._db.execute(
            f"UPDATE {self._refs_table(kind)} SET refs=? WHERE product_id=?", (json.dumps(refs), product_id)
        )

    @staticmethod
    def _refs_table(kind: str) -> str:
        return {"store": "store_drafts", "ads": "ad_drafts"}[kind]

    # --- launch -----------------------------------------------------------

    def claim_launch(self, product_id: str) -> bool:
        """Reserve the right to launch, so two processes cannot both create a campaign."""
        cutoff = (datetime.now(timezone.utc) - CLAIM_TIMEOUT).isoformat(timespec="seconds")
        cursor = self._db.execute(
            "UPDATE products SET launch_claimed_at=? WHERE product_id=? AND status='DRAFT_READY'"
            " AND (launch_claimed_at IS NULL OR launch_claimed_at < ?)",
            (_now(), product_id, cutoff),
        )
        return cursor.rowcount == 1

    def release_launch(self, product_id: str) -> None:
        self._db.execute("UPDATE products SET launch_claimed_at=NULL WHERE product_id=?", (product_id,))

    def committed_daily_budget(self, *, excluding: str) -> Decimal:
        """Daily budget of every other campaign that exists or is being launched."""
        rows = self._db.execute(
            "SELECT a.data FROM ad_drafts a JOIN products p USING (product_id)"
            " WHERE p.product_id != ? AND (p.status='LIVE_PAUSED' OR p.launch_claimed_at IS NOT NULL)",
            (excluding,),
        )
        return sum(
            (AdCampaignDraft.model_validate_json(r["data"]).ad_set.daily_budget for r in rows), Decimal(0)
        )

    def record_auto_pause(self, product_id: str, reason: str) -> bool:
        """Returns True only the first time, so the operator is told once."""
        with self._transaction():
            cursor = self._db.execute(
                "UPDATE ad_drafts SET pause_reason=? WHERE product_id=? AND pause_reason IS NULL",
                (reason, product_id),
            )
            if cursor.rowcount == 0:
                return False
            self._audit(product_id, "system", "auto_paused", reason)
        return True

    # --- notifications ----------------------------------------------------

    def claim_notification(self, product_id: str, kind: str, channel: str) -> bool:
        """Claim before sending; False means it was already sent on this channel."""
        cursor = self._db.execute(
            "INSERT OR IGNORE INTO notifications VALUES (?,?,?,?)", (product_id, kind, channel, _now())
        )
        return cursor.rowcount == 1

    def release_notification(self, product_id: str, kind: str, channel: str) -> None:
        self._db.execute(
            "DELETE FROM notifications WHERE product_id=? AND kind=? AND channel=?", (product_id, kind, channel)
        )

    # --- audit ------------------------------------------------------------

    def audit(self, product_id: str | None, actor: str, action: str, detail: str = "") -> None:
        self._audit(product_id, actor, action, detail)

    def _audit(self, product_id: str | None, actor: str, action: str, detail: str) -> None:
        self._db.execute(
            "INSERT INTO audit_log (at, product_id, actor, action, detail) VALUES (?,?,?,?,?)",
            (_now(), product_id, actor, action, detail),
        )

    def audit_entries(self, product_id: str | None = None) -> list[dict[str, Any]]:
        where, params = ("WHERE product_id=?", (product_id,)) if product_id else ("", ())
        return [dict(r) for r in self._db.execute(f"SELECT * FROM audit_log {where} ORDER BY id", params)]
