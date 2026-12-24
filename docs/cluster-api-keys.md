Cluster API keys

The development/production buttons navigate to /dashboard/{user}/{clusterUUID}/keys/new with an explicit environment query. The server verifies cluster ownership. The dedicated page uses the supplied name/environment, expiration, scope checklist and footer layout. Back/Done return to the API Keys section.

Go stores keys in pollybase_cluster_api_keys with owner and cluster foreign keys, environment, name, non-secret prefix, SHA-256 hash, scopes, expiration, last use and revocation timestamps. Secrets contain 256 random bits and are returned only once. Listing never returns hashes or secrets. Development and production keys have distinct pb_dev_/pb_prod_ prefixes. The existing destructive-action MFA policy protects key creation and revocation. Account events record creation/revocation without recording the secret.

Keys are scoped to one cluster. Gateway reads require gateway:read and supported writes require gateway:write. The cluster:orchestrate scope permits settings changes and lifecycle actions, subject to network checks and the account’s destructive-action MFA policy. Keys cannot issue new keys. Owners can recover access through dashboard settings when a cluster is paused or its IP rules block their network.

## Network access

With no CIDR rules, authenticated clients may connect from any address. The first rule restricts access to listed networks. Removing the last rule restores access from any network. The dashboard’s settings page remains available to the signed-in owner. Pausing blocks new gateway operations and leaves external databases and existing workers running.

Keep the Go listener private on loopback with Next.js on the same host. Development uses the Node socket peer address. For production with clients connecting directly to Next.js, set POLLYBASE_DIRECT_HTTP=1 and restart Next.js. Leave this unset behind a reverse proxy because its socket address belongs to the proxy. The Vercel path reads x-vercel-forwarded-for. Other reverse proxies require a trusted client address integration before enabling allowlists. Unknown client addresses are denied when rules exist.

General settings persist the cluster name and description. The control plane runs where the service is deployed. Legacy region and maintenance preferences have no scheduling or routing effect. Plan downtime separately for operations that require a write freeze.
