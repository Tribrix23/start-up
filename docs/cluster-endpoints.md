# Cluster endpoints

Every cluster has a stable `endpoint_ref` stored in PostgreSQL. The generated value is based on its immutable UUID, survives renames, and is backfilled for existing clusters by the backend migration. It is an address, not an access credential.

Generated endpoints default to `<application-origin>/api/gateway/<endpoint_ref>`.
Local development and Vercel-hosted domains use this path and do not require
wildcard DNS. Setting `CLUSTER_ENDPOINT_DOMAIN` to an owned custom domain opts
into `https://<endpoint_ref>.<domain>`; configure its wildcard DNS and TLS first.
Restart Next.js after changing environment variables. Endpoint references are
unchanged, and existing configured subdomain routes remain supported.

For production, configure wildcard DNS `*.pollybase.com` to your hosting provider and attach a wildcard TLS certificate/domain to the deployment. Preserve the original Host header through your reverse proxy. DNS and TLS must be configured outside this repository. Existing apex, `www`, and other application subdomains do not match the reserved `pb-` endpoint reference format.

The Connect menu loads the endpoint from the database through an authenticated owner-only API. It offers the endpoint URL, query endpoint, cluster ID, discovery cURL command, and key management. It never exposes database credentials or invents a publishable key. Keys are created in cluster settings and shown only at creation.

## API

All requests require `Authorization: Bearer YOUR_CLUSTER_KEY`. These endpoints are intended for your application server; browser session cookies cannot authenticate the subdomain API. Browser cross-origin requests are not enabled. The same gateway is available at `/api/gateway/<endpoint_ref>` for environments without wildcard DNS.

| Method | Path | Scope | Behavior |
| --- | --- | --- | --- |
| GET | `/` | `gateway:read` | API discovery |
| GET | `/v1/databases` | `gateway:read` | Registered database IDs, names, adapters |
| GET | `/v1/tables` | `gateway:read` | Discover logical tables and their target IDs |
| POST | `/v1/select` | `gateway:read` | Read a table by name |
| POST | `/v1/insert` | `gateway:write` | Insert one row by name |
| GET, PUT, DELETE | `/v1/databases/<id>/records[/<key>]` | `gateway:read` / `gateway:write` | Built-in PollyDB record storage |
| POST | `/v1/query` | `gateway:read` | Read-only SQL against the selected database |
| GET | `/v1/collections` | `gateway:read` | Active configured collections |
| POST | `/v1/collections/<id>/query` | `gateway:read` | Structured collection query |
| GET | `/v1/collections/<id>/records` | `gateway:read` | Paginated records |
| GET | `/v1/collections/<id>/records/<key>` | `gateway:read` | Read a record |
| PUT, DELETE | `/v1/collections/<id>/records/<key>` | `gateway:write` | Existing collection write protocol |

Record keys in gateway paths use letters, numbers, underscores and hyphens. Collection writes retain the existing idempotency and revision requirements. Collection sharding operates independently of SQL read routing.

## Logical tables

Discovery returns `{tables: [{name, kind, databaseId?, collectionId?, key?, partitionKey?}]}`. It inspects the public schema on registered PostgreSQL connections, including Neon and Supabase, active sharded collections and PollyDB's records table. MongoDB is excluded. Direct PostgreSQL names must be simple identifiers of at most 63 characters. Active replication destinations and managed shard projections are excluded as standalone targets.

Send one of these JSON bodies to the corresponding endpoint.

```json
{"table":"item","limit":25,"consistency":"auto"}
```

```json
{"table":"orders","row":{"id":101,"customer_id":42,"total":1500}}
```

Names are case-sensitive. Ambiguous names return 409. Supply a databaseId or collectionId alongside table to pin the target. Unavailable catalogs return 503 rather than guessing. Discovery uses live queries with up to three parallel database checks per request and an eight-second deadline. Pin the target for frequently accessed tables. A cluster key grants cluster-wide access within its scopes. Review existing gateway:write keys before deployment because they can insert into eligible public tables.

Select reads all columns with a limit of 1–100. PostgreSQL and PollyDB return table.columns and positional rows in database text format. Collections return records with a document and optional nextCursor. The local JavaScript SDK converts both formats to named rows. Direct inserts return inserted, PollyDB returns saved and key, and collection inserts return commit metadata. For PollyDB use a row with key and document. Include both primary and partition fields for a collection. Supply Idempotency-Key for replayable collection writes. Direct SQL writes through /v1/query remain disabled.

## Automatic read routing

Pass the **source** database ID to `/v1/query`. With `"consistency":"auto"` (the default), single-table SELECTs can use a streaming replica of that exact table. No routing policy is required. Joins, PollyDB reads and queries without an eligible replica stay on the requested database. The response header `X-Pollybase-Route` indicates `source` or `replica`.

Replica reads can return older data. For read-after-write consistency, pass the source ID and `"consistency":"strong"`. This bypasses balancing and reads the specified database directly. Passing a destination ID explicitly still addresses that destination.

The gateway requires a replication check within 120 seconds, at most 1 MiB of reported WAL backlog and a ready subscription with a recent worker message within 90 seconds. These checks do not guarantee a maximum age for individual rows. Each gateway process favors low latency, low backlog and fewer in-flight requests, with occasional sampling of other eligible replicas. It admits two concurrent reads per subscription, backs off after failures and allows one recovery probe. Replica selection and up to two distinct replica attempts share a 2.5-second budget before source fallback. Only an unavailable replica (503) triggers a second replica attempt. If the source and eligible replicas are unavailable the read fails. Strong reads never fail over.

Optional overrides in Topology restrict the eligible destinations. Choose primary-only, a percentage of reads to send to replicas, or round robin to alternate between the source and rotating replicas. Conflicting active overrides on the same source keep reads on the source.

```sh
curl 'https://pb-REFERENCE.pollybase.com/v1/databases' \
  -H 'Authorization: Bearer YOUR_CLUSTER_KEY'

curl 'https://pb-REFERENCE.pollybase.com/v1/query' \
  -H 'Authorization: Bearer YOUR_CLUSTER_KEY' \
  -H 'Content-Type: application/json' \
  --data '{"databaseId":"DATABASE_UUID","sql":"SELECT * FROM public.items LIMIT 50"}'
```

Built-in Pollybase databases store JSON records in PollyDB with a shared database/backup allowance; see [Pollybase storage](pollybase-storage.md).

SQL queries use the explorer's catalog-validated SELECT compiler, a read-only transaction, bounded results, a timeout, and a shared concurrency limit. This supports the existing restricted SELECT grammar, not arbitrary SQL, PostgreSQL wire connections, or MongoDB commands. Cluster ownership, key scopes, key revocation/expiration, paused state and network restrictions apply on every request. Legacy `/sharding` API paths remain compatible.

Appearance settings are loaded from the authenticated account's database row when the dashboard renders. Controls update shared surface, border and text colors immediately; changes are serialized and saved after a 500 ms debounce. The sidebar honors Open, Closed and Expand on hover across account and cluster views. Save failures are shown in account preferences.
