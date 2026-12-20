Cluster API keys

The development/production buttons navigate to /dashboard/{user}/{clusterUUID}/keys/new with an explicit environment query. The server verifies cluster ownership. The dedicated page uses the supplied name/environment, expiration, scope checklist and footer layout. Back/Done return to the API Keys section.

Go stores keys in pollybase_cluster_api_keys with owner and cluster foreign keys, environment, name, non-secret prefix, SHA-256 hash, scopes, expiration, last use and revocation timestamps. Secrets contain 256 random bits and are returned only once. Listing never returns hashes or secrets. Development and production keys have distinct pb_dev_/pb_prod_ prefixes. The existing destructive-action MFA policy protects key creation and revocation. Account events record creation/revocation without recording the secret.

Keys authenticate only supported endpoints for their own cluster. gateway:read permits the cluster settings/metadata GET. cluster:orchestrate permits settings PATCH and lifecycle POST, still subject to allowlist, pause and destructive-action MFA policies. No key can create more keys, access account data or cross a cluster boundary. gateway:write is stored as a future gateway capability; no query/mutation gateway currently exists, and unmapped endpoints are denied. Development/production labels do not create separate physical infrastructure.

The future gateway must invoke the same cluster-bound authentication and network policies. A paused cluster rejects key traffic; owners can resume it through their browser session.
