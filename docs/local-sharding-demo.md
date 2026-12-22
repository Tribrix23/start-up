# Existing-database curl demonstration

Verified in the existing **david** cluster using **firstdb** and **seconddb**. No new database or cluster was created.

- Demo source: `public.sharding_demo_20261222_api` in firstdb.
- Policy: **Curl demo · existing data**.
- Collection: `b2cc0560-849a-40c3-bbbb-6ebf384194f0`.
- Started with **120 existing sample rows**. Updated one, deleted one, and inserted one during copying. Final live managed records: **120**.
- This demonstration uses **one copy per record**, showing storage distribution rather than mirroring.

| Database | Managed live records |
| --- | ---: |
| firstdb | 79 |
| seconddb | 41 |
| Total | 120 |

Tenant placement was checked directly on both databases: all records for each tenant are together on one shard.

Actual curl.exe requests verified source reads/writes, a delete and insert while copying, filtered queries, confirmed cutover, managed reads/writes, and an old write retry that did not overwrite a newer managed update. The deleted event-0002 returns 404. Successful reads/writes/queries returned 200; creation returned 201 and cutover confirmation returned 202.

The original demo table retains 120 rows and is write-fenced. Its event-0001 message remains updated-during-copy, while Pollybase returns after-cutover. Other application tables were not migrated.

## Repeat a read

Set POLLYBASE_API_KEY to your own david cluster key with gateway:read. The temporary demo key has been revoked.

```powershell
curl.exe --silent --show-error --header "Authorization: Bearer $env:POLLYBASE_API_KEY" "http://localhost:3000/api/clusters/dfeb240d-93b2-4f51-ae53-31a13884b048/sharding/b2cc0560-849a-40c3-bbbb-6ebf384194f0/records/event-0001"
```

The response document contains:

```json
{"id":"event-0001","tenant_id":"tenant-01","message":"after-cutover"}
```

The demo policy, collection, and source table remain available for inspection.
