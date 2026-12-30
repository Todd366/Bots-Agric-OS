#!/usr/bin/env bash
# Database backup. Storage files (photos) are NOT included.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL first}"
umask 077
mkdir -p backups
out="backups/agric-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --schema=public --schema=private --schema=auth --file="$out"
pg_restore --list "$out" > /dev/null
echo "Backup written: $out"
