#!/bin/sh
set -eu
{ printf 'hostnossl all all all reject
'; cat "$PGDATA/pg_hba.conf"; } > "$PGDATA/pg_hba.conf.next"
mv "$PGDATA/pg_hba.conf.next" "$PGDATA/pg_hba.conf"
