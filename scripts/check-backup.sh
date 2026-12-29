#!/usr/bin/env bash
#
# Proves the nightly backup restores: takes the newest dump from S3, restores it into a temporary
# database, compares it with the live one and drops it. Any failure exits non-zero.
#
# `.github/workflows/backup-check.yml` sends this file to the instance every morning and runs it as
# root. It judges what is in the bucket rather than the exit code of `/srv/itbridge/backup.sh`,
# which skips an empty dump without failing, and says nothing at all on a day cron did not run it.
#
# The live database is only ever read. The one database this creates and drops is `$SCRATCH`.
#
# Prints nothing about the data, the bucket's contents or `backup.sh`: the workflow's log is public.
# The details, and what Postgres says about a failed restore, which can quote a row, go to
# `restore-check.log`, which only root reads.

set -euo pipefail

ENV=${1:?name the environment}
ENV_FILE=${ENV_FILE:-/etc/itbridge/$ENV.env}
WORK_ROOT=${WORK_ROOT:-/var/backups/itbridge}
SCRATCH=itbridge_restore_check
# Under a day: one missed night leaves a dump at least 26 hours old when the morning's check runs.
MAX_AGE_HOURS=24

fail() {
    echo "BACKUP CHECK FAILED: $1" >&2
    [ -z "${LOG:-}" ] || echo "FAILED: $1" >> "$LOG"
    exit 1
}

[ -r "$ENV_FILE" ] || fail "$ENV_FILE is not readable"
# Read line by line, not sourced, for the reason given in backup-before-deploy.sh.
setting() {
    sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

DB=$(setting DB_NAME)
PORT=$(setting DB_PORT)
HOST=$(setting DB_HOST)
ROLE=$(setting DB_USER)
SECRET=$(setting DB_PASSWORD)
BUCKET=$(setting AWS_S3_BUCKET)
REGION=$(setting AWS_REGION)
[ -n "$DB" ] && [ -n "$ROLE" ] && [ -n "$BUCKET" ] || fail "DB_NAME, DB_USER or AWS_S3_BUCKET is not set in $ENV_FILE"
[ "$DB" != "$SCRATCH" ] || fail "DB_NAME is the scratch database's name"
export AWS_DEFAULT_REGION=${REGION:-eu-north-1} TZ=UTC

# Only to create, drop and measure: over the local socket, as the superuser.
as_postgres() {
    (cd / && runuser -u postgres -- env PGPORT="${PORT:-5432}" "$@" 2>> "$LOG")
}
# Everything else, the restore above all. A dump can carry code that runs while it loads, and this
# server holds another application's database: it runs with the application's own rights in
# Postgres and with nobody's on the machine.
as_app() {
    (
        cd /
        export PGHOST="${HOST:-localhost}" PGPORT="${PORT:-5432}" PGUSER="$ROLE" PGPASSWORD="$SECRET"
        runuser -u nobody -- "$@" 2>> "$LOG"
    )
}
query() {
    as_app psql -XAtq -v ON_ERROR_STOP=1 -d "$1" -c "$2"
}

# Every family's data passes through here.
umask 077
mkdir -p "$WORK_ROOT"
LOG=$WORK_ROOT/restore-check.log
: > "$LOG"
# What a killed run left behind; its trap never ran.
find "$WORK_ROOT" -maxdepth 1 -type d -name 'restore-check.*' -exec rm -rf {} +
WORK=$(mktemp -d "$WORK_ROOT/restore-check.XXXXXX")
cleanup() {
    rm -rf "$WORK"
    as_postgres dropdb --if-exists --force "$SCRATCH" ||
        echo "WARNING: could not drop $SCRATCH, see $LOG" >&2
}
trap cleanup EXIT

# --- the newest dump -------------------------------------------------------------------------

aws s3 ls "s3://$BUCKET" --recursive > "$WORK/listing" 2>> "$LOG" || fail "cannot list the bucket, see $LOG"
# `date time size key`. `backup.sh` uploads to `backups/<when>.dump`, so the key does not say whose
# dump it is; anything that carries another name in there is not this one's. Whether the dump really
# is this database's is settled below, from what is in it.
grep -E ' backups/[0-9TZ_:.+-]+\.dump$' "$WORK/listing" | sort > "$WORK/dumps" ||
    fail "there is no nightly dump in the bucket's backups folder"

read -r DAY TIME SIZE KEY < <(tail -n 1 "$WORK/dumps")
DUMPED_AT=$(date -d "$DAY $TIME" +%s)
AGE=$((($(date +%s) - DUMPED_AT) / 3600))
echo "Newest dump: $KEY, $SIZE bytes" >> "$LOG"
echo "The newest dump is $AGE hours old"
# Said, not judged: what is left past the 30 days the bucket's lifecycle rule keeps, and whether an
# expired dump is really gone. With versioning on, expiry only hides it.
KEPT_SINCE=$(date -d '-32 days' '+%F %T')
echo "Dumps kept past 30 days: $(awk -v since="$KEPT_SINCE" '$4 ~ /^backups\// && $1 " " $2 < since' "$WORK/listing" | wc -l)"
VERSIONING=$(aws s3api get-bucket-versioning --bucket "$BUCKET" --query Status --output text 2>> "$LOG") || VERSIONING=unknown
echo "Bucket versioning: $VERSIONING"
[ "$SIZE" -gt 0 ] || fail "the newest dump is empty"
[ "$AGE" -le "$MAX_AGE_HOURS" ] || fail "the newest dump is $AGE hours old: the nightly backup is not running"

# A full disk would take the live database down with it.
LIVE_SIZE=$(query "$DB" "SELECT pg_database_size(current_database())") || fail "cannot query the live database, see $LOG"
DATA_DIR=$(as_postgres psql -XAtqc 'SHOW data_directory') || fail "cannot query Postgres, see $LOG"
NEEDED=$((LIVE_SIZE * 2 + SIZE * 12 + 1073741824))
for DIR in "$WORK_ROOT" "$DATA_DIR"; do
    FREE=$(($(df -Pk "$DIR" | awk 'NR == 2 { print $4 }') * 1024))
    [ "$FREE" -gt "$NEEDED" ] || fail "not enough free disk for a restore"
done

aws s3 cp "s3://$BUCKET/$KEY" "$WORK/dump" --only-show-errors 2>> "$LOG" || fail "cannot download the dump, see $LOG"
if [ "$(head -c 2 "$WORK/dump" | od -An -tx1 | tr -d ' \n')" = 1f8b ]; then
    gunzip -c "$WORK/dump" > "$WORK/plain" 2>> "$LOG" || fail "the dump is a damaged gzip"
    mv "$WORK/plain" "$WORK/dump"
fi
[ -s "$WORK/dump" ] || fail "the newest dump is empty"

# --- the restore -----------------------------------------------------------------------------

STARTED=$(date +%s)
as_postgres dropdb --if-exists --force "$SCRATCH" || fail "cannot drop the last $SCRATCH, see $LOG"
as_postgres createdb --template=template0 --owner="$ROLE" "$SCRATCH" || fail "cannot create $SCRATCH, see $LOG"
# The other application's role shares this server and may connect to any new database by default.
as_postgres psql -Xqc "REVOKE CONNECT ON DATABASE $SCRATCH FROM PUBLIC" || fail "cannot close $SCRATCH, see $LOG"

if [ "$(head -c 5 "$WORK/dump")" = PGDMP ]; then
    as_app pg_restore --no-owner --no-privileges --exit-on-error -d "$SCRATCH" < "$WORK/dump" ||
        fail "the dump does not restore, see $LOG"
else
    # psql takes a script cut short for a finished one, and a script says itself which database it
    # writes to.
    tail -n 20 "$WORK/dump" | grep -q 'PostgreSQL database dump complete' || fail "the dump is cut short"
    ! grep -qE '^(\\c|\\connect|(CREATE|DROP|ALTER) DATABASE)([[:space:]]|$)' "$WORK/dump" ||
        fail "the dump switches databases, so it was not run"
    as_app psql -Xq -v ON_ERROR_STOP=1 -d "$SCRATCH" < "$WORK/dump" > /dev/null ||
        fail "the dump does not restore, see $LOG"
fi
echo "Restored in $(($(date +%s) - STARTED)) seconds"

# --- the comparison --------------------------------------------------------------------------

restored() {
    query "$SCRATCH" "$1" || fail "cannot query the restored database, see $LOG"
}
live() {
    query "$DB" "$1" || fail "cannot query the live database, see $LOG"
}

TABLES="SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
restored "$TABLES" > "$WORK/restored"
live "$TABLES" > "$WORK/live"
grep -qx migrations "$WORK/restored" || fail "the restored database is not the platform's"

# A deploy after the dump may have added or dropped tables; without one the two must agree.
MIGRATIONS="SELECT name FROM migrations ORDER BY name"
restored "$MIGRATIONS" > "$WORK/restored-migrations"
live "$MIGRATIONS" > "$WORK/live-migrations"
if cmp -s "$WORK/restored-migrations" "$WORK/live-migrations"; then
    cmp -s "$WORK/restored" "$WORK/live" || fail "the restored tables are not the live ones"
else
    echo "A deploy ran since the dump, so the lists of tables were not compared"
fi

# The newest thing the journal recorded before the dump has to be in it. This is what tells last
# night's copy of this database from an old one, or from another database with the same tables.
LAST=$(live "SELECT id || ' ' || extract(epoch FROM occurred_at) FROM audit_log WHERE occurred_at < to_timestamp($DUMPED_AT) - interval '1 hour' ORDER BY id DESC LIMIT 1")
[ -n "$LAST" ] || fail "the live journal has nothing from before the dump to recognise it by"
FOUND=$(restored "SELECT id || ' ' || extract(epoch FROM occurred_at) FROM audit_log WHERE id = ${LAST%% *}")
[ "$FOUND" = "$LAST" ] || fail "the dump lacks what the live database held when it was made"
ACCOUNTS=$(restored "SELECT EXISTS (SELECT 1 FROM users)")
[ "$ACCOUNTS" = t ] || fail "the restored database has no accounts"

# A copy of every family's data is not left behind under a green check.
as_postgres dropdb --if-exists --force "$SCRATCH" || fail "cannot drop $SCRATCH, see $LOG"

echo "BACKUP CHECK OK: $(wc -l < "$WORK/restored") tables restored"
