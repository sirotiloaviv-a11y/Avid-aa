"""Feed adapters.

To plug in an API, write a class with ``fetch()`` yielding dicts keyed by the
``CandidateProduct`` field names and hand it to ``load_candidates``. Validation
happens there, so adapters only map field names.
"""

from __future__ import annotations

import csv
import json
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

from pydantic import ValidationError

from ..errors import PipelineError
from ..models import CandidateProduct


class ProductSource(Protocol):
    def fetch(self) -> Iterable[dict[str, Any]]: ...


class JsonSource:
    """A JSON array, or an object with a ``products`` array."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def fetch(self) -> list[dict[str, Any]]:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8-sig"))
        except json.JSONDecodeError as exc:
            raise PipelineError(f"{self.path} is not valid JSON: {exc}") from exc
        if isinstance(data, dict):
            data = data.get("products")
        if not isinstance(data, list):
            raise PipelineError(f"{self.path} must hold a JSON array of products")
        return data


class CsvSource:
    def __init__(self, path: Path) -> None:
        self.path = path

    def fetch(self) -> Iterator[dict[str, Any]]:
        with self.path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                # Drop blanks so optional fields default and required ones say "missing".
                yield {k: v for k, v in row.items() if k and v not in (None, "")}


def open_source(path: Path) -> ProductSource:
    if not path.is_file():
        raise PipelineError(f"Input file not found: {path}")
    match path.suffix.lower():
        case ".json":
            return JsonSource(path)
        case ".csv":
            return CsvSource(path)
        case other:
            raise PipelineError(f"Unsupported feed type {other!r}; use .json or .csv")


@dataclass
class IngestReport:
    products: list[CandidateProduct] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def load_candidates(source: ProductSource) -> IngestReport:
    """Validate every row. A bad row is reported and does not stop the rest."""
    report = IngestReport()
    for number, row in enumerate(source.fetch(), start=1):
        try:
            report.products.append(CandidateProduct.model_validate(row))
        except ValidationError as exc:
            name = row.get("product_id", "?") if isinstance(row, dict) else "?"
            detail = "; ".join(f"{'.'.join(map(str, e['loc'])) or 'row'}: {e['msg']}" for e in exc.errors())
            report.errors.append(f"row {number} ({name}): {detail}")
    return report
