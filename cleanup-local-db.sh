#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
DB_PATH="$SCRIPT_DIR/data/games.sqlite"

printf '%s\n' \
  'This removes the local SQLite game database and its WAL/SHM sidecars.' \
  "Database: $DB_PATH" \
  'Stop the local server first. This permanently deletes local game data.' \
  'Container or mounted databases are not affected.' \
  ''

if [ ! -e "$DB_PATH" ] && [ ! -e "$DB_PATH-wal" ] && [ ! -e "$DB_PATH-shm" ]; then
  printf '%s\n' 'No local database files found.'
  exit 0
fi

printf '%s' 'Continue? [y/N]: '
IFS= read -r answer || answer=
case "$answer" in
  y|Y|yes|YES|Yes) ;;
  *)
    printf '%s\n' 'Cleanup cancelled.'
    exit 0
    ;;
esac

for file in "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"; do
  if [ -e "$file" ] && ! rm -f "$file"; then
    printf 'ERROR: Could not remove %s. Confirm the server is stopped and try again.\n' "$file" >&2
    exit 1
  fi
done

for file in "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"; do
  if [ -e "$file" ]; then
    printf 'ERROR: File remains after cleanup: %s\n' "$file" >&2
    exit 1
  fi
done

printf '%s\n' 'Local database cleanup complete.'
