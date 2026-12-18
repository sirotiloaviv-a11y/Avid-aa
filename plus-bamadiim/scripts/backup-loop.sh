#!/usr/bin/env bash
# Runs scripts/backup.sh every day at 03:00 local time (TZ). Used by the docker-compose "backup" service.
set -uo pipefail
while true; do
  now=$(date +%s)
  next=$(date -d "today 03:00" +%s)
  [ "$next" -le "$now" ] && next=$(date -d "tomorrow 03:00" +%s)
  sleep $(( next - now ))
  bash "$(dirname "$0")/backup.sh" || echo "backup FAILED at $(date -Is)" >&2
done
