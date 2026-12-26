# Pollybase SDK and examples

Install the local ESM client into your server project using Node.js 20.3 or newer. Replace the path with the actual path on your machine.

See the [full JavaScript and TypeScript guide](javascript/README.md) for discovery, SQL reads, PollyDB records, conditional collection writes, pagination and cancellation. For the existing Vercel deployment use `https://pollybase.vercel.app/api/gateway/pb-<reference>` with the real cluster reference from Connect.

```sh
npm install /path/to/start-up/sdk/javascript
```

Use the cluster endpoint from Connect. If Node cannot resolve a development subdomain, use `http://localhost:3000/api/gateway/pb-<reference>` with the same reference. The key needs gateway:read for discovery and selects and gateway:write for inserts. Keep the key in the server environment.

```js
import { createClient } from '@pollybase/sdk';

const db = createClient(process.env.POLLYBASE_URL, process.env.POLLYBASE_API_KEY);
console.table(await db.tables());

const { rows, route } = await db.from('item').select('*', { limit: 20 });
console.log(rows, route);
```

Use matching columns and explicit primary and partition keys for a sharded table. Run write examples only on a test database.

```js
await db.from('orders').insert({ id: 101, customer_id: 42, total: 1500 });
await db.from('records').insert({ key: 'note-1', document: { text: 'Hello' } });
```

For an ambiguous name, select one returned ID explicitly. Pinning also avoids inspecting unrelated databases.

```js
const table = db.from('item', { databaseId: sourceId });
const current = await table.select('*', { consistency: 'strong' });
const orders = db.from('orders', { collectionId });
await orders.insert({ id: 102, customer_id: 42, total: 400 }, { idempotencyKey: 'order-102-v1' });
```

PostgreSQL and PollyDB fields use text or null to retain database precision. Parse a PollyDB document with `JSON.parse(row.document)`. Collection reads return JSON documents. Table selects return a bounded page (default 25, maximum 100). Use the collection query endpoint with its cursor for further pages. Only sharded collections implement the idempotency key. The client never retries inserts. Check persisted state after a timeout before attempting another write.

## Framework packages 0.3.0

All source directories are private. Install the archives in dist together in one command from your consuming project. For example, with React installed:

```sh
npm install /path/to/sdk/dist/pollybase-sdk-0.3.0.tgz /path/to/sdk/dist/pollybase-react-0.3.0.tgz
```

| Project | Entry point | Example |
| --- | --- | --- |
| React | @pollybase/react | [Items](react/Items.jsx) |
| Next.js | @pollybase/react/next on server, @pollybase/react in client components | [GET handler](nextjs/route.js) |
| Expo and React Native | @pollybase/react | [Mobile fetch](expo/items.js) |
| Vue | @pollybase/vue | [Items](vue/Items.vue) |
| Vite | @pollybase/sdk/client | [Fetch](vite/items.js) |
| SvelteKit | @pollybase/sveltekit and @pollybase/sveltekit/server | [GET endpoint](svelte/+server.js) |
| Kotlin | [Android library](kotlin/README.md) | [Items](kotlin/Items.kt) |
| Flutter | [Dart package](flutter/README.md) | [Items](flutter/items.dart) |
| iOS | [Swift package](swift/README.md) | [Items](swift/Items.swift) |
| Django | [Python package](django/README.md) | [View](django/views.py) |

### Application API

Browser and mobile SDKs call your application's /api/<resource> using get, post, put or delete. The examples only implement GET /api/items, returning an array of objects with id and name. Configure your field list, map the table and provide server authentication. The examples grant access to all selected rows for authorized staff. For mobile implement bearer-session validation on the server and use a short-lived app token. Cluster keys stay on your server. Add explicit authorization, input validation and CSRF protection for any write routes you implement.

### Local checks

Run npm --prefix sdk/javascript test. To check adapters, copy tests/frameworks.mjs into a scratch project with all four local archives, Vue 3, React 19 and matching react-test-renderer installed and run node frameworks.mjs.
