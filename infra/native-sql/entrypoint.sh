#!/bin/sh
set -eu
mkdir -p /var/lib/postgresql/certs
cp /run/pollybase-tls/ca.crt /run/pollybase-tls/server.crt /run/pollybase-tls/server.key /var/lib/postgresql/certs/
printf '*:*:*:postgres:%s
' "$(cat /run/secrets/postgres-password)" > /var/lib/postgresql/.pgpass
chown postgres:postgres /var/lib/postgresql/certs/* /var/lib/postgresql/.pgpass
chmod 600 /var/lib/postgresql/certs/server.key /var/lib/postgresql/.pgpass
export PGPASSFILE=/var/lib/postgresql/.pgpass
exec /usr/local/bin/docker-entrypoint.sh "$@"
