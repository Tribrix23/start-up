Account activity

/api/account/activity accepts All events, Authentication, Access tokens, Clusters or Account categories, returns up to 100 most recent owner-scoped records with stable IDs, and exposes no credential hashes or raw user agent. The response merges existing sign-in history with pollybase_account_events. Refresh retrieves current sessions and the selected event category.

Database triggers capture successful cluster, token, profile, preference, notification and billing-profile mutations in the same transaction. Last-used token updates and no-op settings updates do not create noise. Existing sign-in history remains visible; earlier non-login operations are not reconstructed. This is an account event feed, not an append-only compliance audit system.
