#!/usr/bin/env bash
# Restore a backup INTO the database in DATABASE_URL. Destructive: replaces existing objects.
# Usage: DATABASE_URL=... bash scripts/restore.sh backups/plus_bamadiim_YYYYMMDDTHHMMSSZ.dump
set -euo pipefail
FILE="${1:?usage: restore.sh <file.dump>}"
: "${DATABASE_URL:?DATABASE_URL is required}"
if [ -f "$FILE.sha256" ]; then (cd "$(dirname "$FILE")" && sha256sum -c "$(basename "$FILE").sha256"); fi
read -r -p "This will overwrite data in the target database. Type RESTORE to continue: " ok
[ "$ok" = "RESTORE" ] || { echo "aborted"; exit 1; }
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="${DATABASE_URL%%\?*}" "$FILE"
echo "restore complete"
