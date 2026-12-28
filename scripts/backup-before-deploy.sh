#!/usr/bin/env bash
#
# Dumps the environment's database on the instance and proves the dump can be read, before a deploy
# runs its migrations. Any failure exits non-zero, and the deploy stops there with the old version
# still serving.
#
# The deploy workflow and `scripts/redeploy.sh` both send this file to the instance and run it as
# root, between `fetch-env.sh` and `deploy.sh`. It is sent rather than read from the checkout
# because the checkout there is still the previous release's.
#
# It is not `/srv/itbridge/backup.sh`. That one skips an empty dump without failing, so that one
# database cannot stop another's nightly copy - right for a cron job, and useless as a gate. This
# dump stays on the instance, because what it guards against is a migration, not a lost disk; the
# nightly copy in S3 is for the disk.
#
# Prints nothing about what is in the tables: the workflow's log is public.

set -euo pipefail

ENV=${1:?name the environment}
ENV_FILE=${ENV_FILE:-/etc/itbridge/$ENV.env}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/itbridge}
KEEP_DAYS=14

fail() {
    echo "BACKUP FAILED, nothing was deployed: $1" >&2
    exit 1
}

[ -r "$ENV_FILE" ] || fail "$ENV_FILE is not readable"
# Read line by line, not sourced: the shell would run what it finds in the other values, and an
# error there would print a piece of one into the public log.
setting() {
    sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

PGHOST=$(setting DB_HOST)
PGPORT=$(setting DB_PORT)
PGUSER=$(setting DB_USER)
PGPASSWORD=$(setting DB_PASSWORD)
PGDATABASE=$(setting DB_NAME)
export PGHOST=${PGHOST:-localhost} PGPORT=${PGPORT:-5432} PGUSER PGPASSWORD PGDATABASE
[ -n "$PGDATABASE" ] && [ -n "$PGUSER" ] || fail "DB_NAME or DB_USER is not set in $ENV_FILE"

# Every family's data is in these files.
umask 077
mkdir -p "$BACKUP_DIR"
FILE=$BACKUP_DIR/$ENV-before-deploy-$(date -u +%Y%m%dT%H%M%SZ).dump
trap 'rm -f "$FILE.partial"' EXIT

pg_dump --format=custom --no-owner --file="$FILE.partial" || fail "pg_dump did not finish"

# A dump that exists is not yet one that restores: read all of it back, and find the data of every
# table the database has.
pg_restore --file=/dev/null "$FILE.partial" || fail "the dump cannot be read back"
TABLES=$(psql -XAtc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
DUMPED=$(pg_restore --list "$FILE.partial" | grep -c ' TABLE DATA public ' || true)
[ "$TABLES" -gt 0 ] || fail "the database has no tables"
[ "$TABLES" -eq "$DUMPED" ] || fail "$DUMPED of $TABLES tables are in the dump"

mv "$FILE.partial" "$FILE"
echo "BACKUP OK: $FILE, all $TABLES tables, read back whole"

# By age, not by count: a deploy retried a few times must not push out the copy from before the
# migration that broke it. `.partial` is what a killed run leaves behind.
find "$BACKUP_DIR" -maxdepth 1 -name "$ENV-before-deploy-*.dump*" -mtime "+$KEEP_DAYS" -delete
