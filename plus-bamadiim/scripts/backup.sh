#!/usr/bin/env bash
# Database backup: compressed custom-format pg_dump + checksum + readability check + retention.
# Usage: DATABASE_URL=... bash scripts/backup.sh   (writes to ./backups or $BACKUP_DIR)
# Retention: dumps older than BACKUP_RETENTION_DAYS (default 14) are pruned; set BACKUP_PRUNE=false to skip.
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
DIR="${BACKUP_DIR:-$(cd "$(dirname "$0")/.." && pwd)/backups}"
KEEP="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$DIR/plus_bamadiim_${STAMP}.dump"
# Strip query params (e.g. ?schema=) that pg_dump does not understand.
URL="${DATABASE_URL%%\?*}"
pg_dump --format=custom --no-owner --no-privileges --file="$FILE" "$URL"
sha256sum "$FILE" > "$FILE.sha256"
pg_restore --list "$FILE" > /dev/null
if [ "${BACKUP_PRUNE:-true}" = "true" ]; then
  find "$DIR" -maxdepth 1 -type f -name 'plus_bamadiim_*.dump*' -mtime +"$KEEP" -print -delete
fi
echo "backup ok: $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"
