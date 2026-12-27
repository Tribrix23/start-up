# @pollybase/sdk

Version 0.4.0 requires the matching updated Pollybase gateway. Deploy the gateway before upgrading clients.

ESM package for Node.js 20.3+ with TypeScript declarations and no runtime dependencies.

```sh
npm install @pollybase/sdk
```

Use this client on your application server. Store the cluster key in a server environment variable.
For deployments without wildcard DNS, set `POLLYBASE_URL` to the frontend origin followed by
`/api/gateway/pb-<reference>`. Replace the entire `pb-<reference>` with the endpoint reference
from Connect. A cluster subdomain also works when configured. Leave off `/v1`.
Use HTTPS outside loopback development.

### Current limits

- `query()` accepts the gateway's validated read-only SELECT subset, not arbitrary
  PostgreSQL SQL. The SDK has no multi-operation transaction API; table insert,
  update and delete each operate on one row. Dashboard SQL features do not imply
  equivalent SDK capabilities.
- Direct PostgreSQL and ready typed sharded table reads support column sorting,
  range filters and LIKE/ILIKE. Global sharded queries have scan/time budgets
  described below; deploy the updated gateway to enable them.
- Requests pass through the Pollybase gateway. Measure end-to-end latency with
  your actual gateway and database regions before choosing an architecture.
- Use the path endpoint shown in Connect unless wildcard routing has been
  provisioned for your custom endpoint domain.

```js
import { createClient } from '@pollybase/sdk';

const db = createClient(process.env.POLLYBASE_URL, process.env.POLLYBASE_API_KEY);
console.log(await db.info());
console.table(await db.databases());
console.table(await db.tables());
console.table(await db.collections());
```

Grant `gateway:read` for discovery and reads. Add `gateway:write` only for writes.
The key operates across the cluster. Authorize end users on your server before accessing data.
Keep the key out of browsers, mobile apps, logs and source control.

## Tables and SQL

Use the database ID returned by discovery. A table can also be pinned with `{collectionId}`.
Without a pin the gateway must resolve a unique name.

```js
const items = db.from('items', {databaseId});
const page = await items.select('*', {limit: 10, consistency: 'strong'});
const result = await db.query(databaseId, 'SELECT * FROM public.items LIMIT 10');
console.log(result.columns, result.rows, result.route, result.more);
```

The gateway accepts restricted read-only SELECT statements. Use fixed SQL and never interpolate
user input. The SQL interface retains database text and nulls and may read a replica. Table reads use the source for PostgreSQL, or the logical collection for sharded tables.
For a read after a write, specify the source database and strong consistency.
Table reads return 1–100 rows, default 25. Pass `nextCursor` back as `cursor` with the same table target, filters, columns, and ordering. Pages are not snapshots: concurrent writes can change later results. PostgreSQL pagination uses a stable primary-key tie-breaker and an offset cursor, capped at one million rows. Equality-only sharded reads without explicit ordering retain record-key continuation and may return an empty page with a continuation. Explicit column ordering or other filters on typed sharded tables use query-bound offset cursors over a global committed-row evaluation.

Use `await items.insert({id: 101, name: 'Demo'})` to insert one row. Include the primary and
partition fields on sharded tables. An insert is create-only.

For PostgreSQL Table API writes, pass a unique key in the options for each logical
insert, update or delete, for example `await items.insert({id: 101, name: 'Demo'}, {idempotencyKey: 'order-101-create'})`.
Use 8–128 visible ASCII characters. Keep the same key, target, filters, body and version
on a retry. Sharded updates and deletes also require `ifMatch`. The SDK leaves Table API
retries to the caller. If you receive `COMMIT_UNKNOWN` or `WRITE_ROUTE_CHANGED`, check
the original operation on the source before deciding whether to issue another write.
An unresolved provider receipt can continue to block a retry.

## Built-in PollyDB records

```js
const notes = db.database(databaseId);
await notes.put('note-1', {text: 'Hello'});
const note = await notes.get('note-1');
let cursor = null;
do {
  const page = await notes.list({limit: 50, cursor});
  console.log(page.records.map(record => record.key));
  cursor = page.nextCursor;
} while (cursor);
// await notes.delete('note-1');
```

Put replaces the whole document or creates it. A record key has 1–100 letters, digits,
underscores or hyphens. These operations apply to built-in storage only.

## Sharded collections

```js
const orders = db.collection(collectionId);
const page = await orders.query({partitionKey: '42', where: {paid: true}, limit: 20});
const keys = await orders.list({partitionKey: '42', limit: 20});
const order = await orders.get('order-101');
await orders.put(order.key, {...order.document, paid: true}, {
  partitionKey: '42', ifMatch: order.version, idempotencyKey: 'order-101-paid-v1'
});
// To delete, supply the current version and a distinct operation ID.
// await orders.delete(order.key, {ifMatch: currentVersion, idempotencyKey: 'order-101-delete-v1'});
```

Query returns records. List returns keys. Continue with the same filters and
`cursor: page.nextCursor` until it is null, even when a filtered page is empty.
Pages are not snapshots. Use up to eight top-level scalar equality filters.
Each write requires a distinct 8–128 character visible ASCII idempotency key. Reuse it only
for the identical operation. Keep versions as decimal strings. Set `ifMatch: '0'` to
create only, or pass the version from a read to guard a replacement. Omitting the version
allows an unconditional write.

## Errors and cancellation

Gateway failures throw `PollybaseError` with `status`, `code`, `requestId`, `retryAfter`, and `retryable`. Cancellation uses `CANCELLED`, deadlines use `TIMEOUT`, and transport failures use `NETWORK_ERROR`. Gateway-provided codes are preserved. Inspect the record before repeating a write whose outcome is unclear.

Read-only requests retry transient network failures and HTTP 408/429/502/503/504 at most twice by default. Collection `put`/`delete` retry only with their required idempotency key; each attempt retains exactly the same body, version, and key. Table `insert`/`update`/`delete` and PollyDB record writes are **not** automatically retried. `Retry-After` is respected; if it exceeds the configured delay ceiling the error is returned. Cancellation and the total request deadline also stop retry waits. Set `maxRetries:0` to disable retries.

Pass `{timeout: 22000, maxRetries: 2, maxRetryDelay: 3000, fetch: customFetch}` to createClient as the optional third argument.
Timeout is in milliseconds per request. Request options accept an AbortSignal in `signal`.
Use `npm test` inside the source package to run local tests.

## License

Apache-2.0. See [LICENSE](LICENSE).

## Application and server entry points

Browser and Vite apps import createAppClient from `@pollybase/sdk/client`. Use `const app = createAppClient()` and `await app.get('items')` to request /api/items with a same-origin session. Supply getCsrfToken when your server uses the X-CSRFToken header. For mobile supply an HTTPS application origin and getToken callback returning a short-lived user session. The client also supports post, put and delete for routes you implement. No write routes are enabled automatically.

On your server mount a GET handler for /api/items. Verify your own session and restrict fields. A `scope` callback can add trusted tenant equality predicates before database execution. A configured scope returning null or an empty object is denied. Derive the tenant from a verified session, not a URL parameter. Existing unscoped handlers remain suitable only for users authorized to see every returned row.

```js
import {createClient} from '@pollybase/sdk';
import {createListHandler} from '@pollybase/sdk/server';

const client = createClient(process.env.POLLYBASE_URL, process.env.POLLYBASE_API_KEY);
export const GET = createListHandler({
  client, table:'item', fields:['id', 'name'],
  authorize: async request => (await verifySession(request))?.role === 'admin'
});
```

Provide verifySession from your own authentication system. Never pass a cluster key to createAppClient.

## Pagination, filters, and sorting

```js
const orders = db.from('orders'); // Resolves the unique logical table, including its sharding policy.
const options = {
  limit: 20,
  where: {tenant_id: tenantId},
  order: {column: 'order_number', desc: false}
};
const first = await orders.select(['order_number', 'status'], options);
if (first.nextCursor) {
  const second = await orders.select(['order_number', 'status'], {...options, cursor:first.nextCursor});
}
```

`where` combines equality predicates with AND. `filters` accepts `{column,op,value}` entries: direct PostgreSQL and ready typed sharded table reads support `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `like`, `ilike`, `isNull`, and `notNull`. Values are bound parameters and columns are catalog validated. Use `describe()` and `explain()` to inspect the schema and routing. Composite-primary-key PostgreSQL tables support reads; mutations require a single-column primary key. The built-in `records` table supports reads and uses `database(id).put/delete` for writes.

### Global sorting and filters on sharded tables

```js
const products = db.from('products', {collectionId});
const options = {
  filters: [
    {column: 'price', op: 'gte', value: 10},
    {column: 'price', op: 'lt', value: 100},
    {column: 'name', op: 'ilike', value: '%keyboard%'}
  ],
  order: {column: 'price', desc: true},
  limit: 20
};
const first = await products.select('*', options);
const second = first.nextCursor
  ? await products.select('*', {...options, cursor: first.nextCursor})
  : null;
```

The gateway verifies committed versions across shard owners, deduplicates mirrors,
and evaluates typed PostgreSQL predicates and one global order before pagination.
Numeric ordering uses numeric values; bigint/numeric response values remain strings
to preserve precision. Ties use the typed primary key ascending; NULLs sort last.
Text uses C collation for consistent ordering across database regions.

This initial global engine supports up to **10,000 live rows per collection**,
**16 MiB of scanned row payload**, and the existing **15-second request deadline**.
It scans the collection again for each page and requires temporary-table permission
on shard connections. Temporary rows stay on a customer shard connection and are
rolled back, not copied into persistent control-plane storage. Budgets return
`QUERY_BUDGET_EXCEEDED`; missing committed data returns `SHARD_UNAVAILABLE`. Neither
case returns successful partial results. This is not an indexed query engine for
large collections. Equality-only default reads retain the existing streaming path.
The lower-level `collection().query()` interface remains equality-only. Single-row
mutation scope filters also retain their existing equality restrictions.

## Single-row mutations

```js
// Ordinary PostgreSQL table: the primary key chooses one row; the tenant predicate must also match.
await orders.update('order-101', {status:'paid'}, {where:{tenant_id:tenantId}});
await orders.delete('order-101', {where:{tenant_id:tenantId}});

// Sharded table: first read the version using its logical collection ID.
const routing = await orders.explain();
const current = await db.collection(routing.table.collectionId).get('order-101');
await orders.update('order-101', {status:'paid'}, {
  where:{tenant_id:tenantId},
  ifMatch:current.version,
  idempotencyKey:crypto.randomUUID()
});
```

Updates are patches. Primary keys are immutable. Ordinary shard keys are immutable;
in an enrolled colocated family, updating a child's foreign key atomically moves
it to its new parent's owners. Sharded table mutations require both `ifMatch` and
`idempotencyKey`. Retry an uncertain move with the identical patch, version and
key; a confirmed version conflict requires reading the latest record and reviewing
the change. Ordinary PostgreSQL tables accept equality filters as write
preconditions and reject collection-version `ifMatch`. No bulk update/delete is exposed.

```js
const items = db.from('items', {collectionId: itemsCollectionId});
const item = await db.collection(itemsCollectionId).get('42');
await items.update('42', {category_id: 7}, {
  ifMatch: item.version,
  idempotencyKey: 'move-item-42-category-7-v1'
});
```

The destination category must exist. Both categories and items consume their own
account table slots. Related-family migration/rebalancing pauses API access during
maintenance. See [the backend group contract](../../docs/colocated-sharding.md).

## Tenant-scoped list endpoint

```js
export const GET = createListHandler({
  client:db, table:'orders', fields:['order_number','status'], paginated:true,
  authorize:(_request, session)=>session?.verified===true,
  scope:(_request, session)=>session?.tenantId ? {tenant_id:session.tenantId} : null
});
```

Pass trusted session context from your framework's authentication middleware. `paginated:true` returns `{rows,nextCursor}` and accepts a `cursor` query parameter. The caller cannot override the server's tenant filter. Without this option, existing handlers continue returning an array.

## Generate TypeScript types

Keep your gateway URL and read-scoped key in server environment variables `POLLYBASE_URL` and `POLLYBASE_API_KEY` (or `POLLYBASE_ENDPOINT` and `POLLYBASE_KEY`).

```sh
npx pollybase-sdk types --out pollybase.types.ts
# To resolve a repeated table name:
npx pollybase-sdk types --out orders.types.ts --table orders --collection-id COLLECTION_UUID
```

The output path must not exist. Types are generated from authorized table metadata, include Row/Insert/Update shapes, and never include credentials. Regenerate after schema changes. PostgreSQL bigint/numeric values are returned as strings by table reads; generated types also allow numbers for collection payload compatibility. Unrecognized/custom types remain `unknown`.

```ts
import {createTypedClient} from '@pollybase/sdk';
import type {Tables} from './pollybase.types';
const typed = createTypedClient<Tables>(process.env.POLLYBASE_URL!, process.env.POLLYBASE_API_KEY!);
const page = await typed.from('orders').select(['order_number','status']);
```

## Routing inspection

```js
const schema = await orders.describe(); // columns, nullability, defaults, primary key
const routing = await orders.explain(); // logical target, policy, shard key, import state, capabilities
```

Routing inspection exposes no connection strings or credentials. It describes the selected route and migration state; it is not a guarantee of future availability. Application code continues using the logical table; Pollybase chooses the database for sharded operations.

## Two databases without a policy

A policy is not required to access an ordinary connected PostgreSQL database or a PollyDB partition. Use `databases()` to discover their IDs and pin each table with `databaseId`. A connection does not automatically combine, shard, join, mirror, or synchronize databases. If a table name is unique you may omit the target; duplicate table names require an explicit target.

```js
const connections = await db.databases();
const first = connections.find(connection => connection.name === 'db1');
const second = connections.find(connection => connection.name === 'db2');
if (!first || !second) throw new Error('Connect both databases first');
const firstItems = db.from('item', {databaseId:first.id});
const secondItems = db.from('item', {databaseId:second.id});
const [firstPage, secondPage] = await Promise.all([
  firstItems.select('*', {limit:20}),
  secondItems.select('*', {limit:20}),
]);
```

For a built-in PollyDB `records` interface, use `db.database(partitionId).list/get/put/delete`. Custom tables on isolated PollyDB use `db.from(table, {databaseId:partitionId})`. Both connections must be healthy, and application servers must authorize their users before accessing the cluster-scoped SDK. MongoDB Atlas table access is not supported by this gateway; registering Atlas does not enable PostgreSQL table APIs for it.

### Related-table consistency

Enrolled related families shard both parent and child tables together. Gateway-managed coordination supports PostgreSQL connections with prepared transactions disabled. During an unfinished write or recovery, Pollybase API reads wait briefly or return a retryable pending response. Retry writes with the same idempotency key and body. Direct provider SQL reads bypass this barrier and may see intermediate changes. Each logical table counts separately toward the account sharding allowance.
