# Go cluster backend

The cluster API now runs in Go with pgxpool (10 database connections), bounded concurrent scrypt work, request size limits, timeouts, PostgreSQL session validation, ownership checks and CLI attempt limits. The Next.js API routes are same-origin forwarding adapters. Authentication, verification emails, onboarding and session issuance still run in Next.js; this is a cluster/CLI backend migration, not a rewrite of those flows.

Run `npm run dev` to launch both Go and Next.js. The launcher reuses an already healthy Go service; restart that service separately after changing its configuration or code. Existing environment configuration is loaded at runtime, never printed. Go must be installed. `GO_BINARY` optionally selects its executable. The Go service defaults to 127.0.0.1:8081; `GO_BACKEND_URL` configures the Next.js upstream. `PUBLIC_ORIGIN` defaults to http://localhost:3000 and must match the browser origin. Set it for production or a different development host. `GO_LISTEN_ADDR` changes the service bind address. The embedded additive schema is applied at startup, preserving existing data.

For a standalone service: run `go build -o pollybase-server .` in backend, then launch the binary with DATABASE_URL and PUBLIC_ORIGIN configured. For Docker, build from the repository root with `docker build -f backend/Dockerfile -t pollybase-api .`. Supply runtime environment secrets through your deployment platform. The Docker image is provided but was not built in this environment. Kubernetes is not necessary for local development.

API: GET/POST /api/clusters, DELETE /api/clusters/{id}, POST /api/cli/connect. Existing account sessions and Node-compatible scrypt password hashes remain valid. The service derives ownership from the session cookie, never a client-supplied user ID. Delete requires a JSON confirmation field containing the exact, case-sensitive cluster name. Delete cascades blueprint nodes and CLI registrations. It does not delete provider databases. Developer is active free; paid plans remain requests. Database schema: database/clusters.sql. Go dependency: [pgxpool](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool).

Run tests in backend with `go test ./...`. Set TEST_DATABASE_URL to run isolated-schema PostgreSQL integration tests. Tests preserve application records. The Python CLI remains a portable API client; its server-side operations now execute in Go.

## Remote users: standalone CLI

Run `npm run cli:build` to produce Windows amd64, Linux amd64, macOS Apple silicon and macOS Intel binaries plus SHA256SUMS in public/downloads. `npm run build` builds the Next.js website without requiring Go on the hosting platform. Run `npm run build:with-cli` in a build environment with Go installed to include the CLI downloads, or upload the output of `npm run cli:build` as deployment artifacts. CLI binaries are ignored by Git and must be supplied separately for production download links to work. Users choose a download on the Connect via CLI page; no repository files, Python runtime, or Go toolchain are needed on their PCs.

The page uses the current website origin. Example on Windows:

    .\pollybase.exe connect https://your-pollybase.example --workspace my-workspace

On macOS/Linux, save as pollybase, run `chmod +x pollybase`, then:

    ./pollybase connect https://your-pollybase.example --workspace my-workspace

Use the deployed HTTPS website for a remote PC. Localhost URLs refer to the user's own computer and are only useful during local development. The deployed Next.js proxy must reach the Go service through GO_BACKEND_URL, and Go PUBLIC_ORIGIN must match the public website. Shipping the binary alone does not deploy the service. The standalone Go CLI does not store account credentials, refuses insecure remote HTTP and redirects, prompts for secrets without echo, and revokes its temporary session on exit when the server is reachable. The older Python client remains for developer use only.

This implements persistent control-plane configuration and authenticated CLI registration. It does not provision AWS/Neon/MongoDB instances, establish a database tunnel, install a VPC agent, issue mTLS certificates, or start replication. Blueprint nodes describe the saved intended topology; they are not deployed database nodes.

API: GET/POST /api/clusters, POST /api/cli/connect. Requests use the existing session and same-origin checks. No public API keys or session tokens are exposed by these responses.

Integration tests create/drop isolated random schemas and leave application records untouched:

    node --conditions=react-server --test scripts/clusters.test.mjs

Set TEST_DATABASE_URL in the test process to enable PostgreSQL integration checks. No env files are loaded by the tests.

CLI HTTP-flow test (no real account credentials):

    python -B -m unittest discover -s backend -p test_cli.py

Database registration now supports PostgreSQL/RDS, Neon, Supabase and MongoDB/Atlas with verified TLS, guarded outbound connections, encrypted persistence and explicit re-testing. See [database connection operations](../docs/database-connections.md) for encryption-key, CA and private-network configuration. The API supports /api/clusters/{id}/databases, /databases/test, and /databases/{connectionId}/test. No application query proxy or replication service is deployed by this feature.

## Saved topology

`GET /api/clusters/{id}/topology` returns node positions, policy draft links, and a revision. `PUT` replaces the graph using that revision; a stale revision returns 409. Nodes must belong to the authenticated user's cluster. PostgreSQL-family adapters can link to one another; MongoDB drafts require another MongoDB target. Replication drafts cannot contain a directed cycle. Disconnecting a registration removes its links from subsequent reads. Deleting the cluster cascades the saved graph.

The embedded startup schema includes `database/cluster-topology.sql`. The topology canvas loads registered databases, supports drag/keyboard movement, scrolling, zoom, fit view, and saved auto-layout. The Policies page reads the same drafts. These records describe intended configuration; they do not execute replication, routing, sharding, or failover.

Run `go test ./...` with `TEST_DATABASE_URL` for isolated-schema persistence and validation tests. From the repository root, run `node --conditions=react-server --experimental-strip-types scripts/topology-http.mjs` with `TEST_DATABASE_URL` pointing to the running local application's database to test the website proxy using disposable fixture records.

Policy drafts can also be created, edited, and deleted directly in Policies. Type-specific settings (shard key/count, replication mode, routing strategy/read weight, and failover checks) are validated by the backend and stored in the graph JSON. Existing links without settings remain readable. No deployment or data movement is performed.

## Live record sharding

See [the sharding runtime guide](../docs/sharding-runtime.md). Hash policies can now create live PostgreSQL collections for records written through the Pollybase API, with immutable versions, exact-version mirrored reads, persisted online rebalance jobs, and guarded cutover/retirement. Existing application tables are not imported. Other policy types remain drafts. The guide describes the production-readiness limits, required persistent Go service, mirror availability tradeoffs, and recovery requirements.

## Native SQL tables

[Native SQL setup and limitations](../docs/native-sql-sharding.md) documents the Citus coordinator path, read-only table readiness, persisted online-conversion jobs, and the TLS Docker development setup. Start with `npm run sql:up` and run `npm run sql:test` on a Docker host. The coordinator URL is required for native SQL routing; original Supabase URLs do not become distributed endpoints. External-provider schema/data import is not implemented by this integration. Native multi-node conversion and concurrent SQL access during third-worker rebalancing passed on the local Docker Desktop cluster. Existing external-provider data has not been imported.
