package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
)

func formatShardVersion(value int64) string { return strconv.FormatInt(value, 10) }

// Collections whose topology policy was deleted retain storage but are inactive.
const activeShardPolicySQL = `(NOT EXISTS(SELECT 1 FROM pollybase_policy_stops p WHERE p.cluster_id=c.cluster_id AND p.policy_id=c.policy_id) AND EXISTS(SELECT 1 FROM pollybase_cluster_topologies t CROSS JOIN LATERAL jsonb_array_elements(coalesce(t.graph->'edges','[]'::jsonb)) edge WHERE t.cluster_id=c.cluster_id AND edge->>'id'=c.policy_id::text AND edge->>'type'='sharding' AND coalesce(edge->>'draft','false')!='true'))`

var shardGatewaySlots = make(chan struct{}, 6)

func (s *server) shardingAPI(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 4 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "sharding" {
		return false
	}
	cid := parts[2]
	var owned bool
	if !uuidPattern.MatchString(cid) {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if err := s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_clusters WHERE id=$1 AND user_id=$2)", cid, user).Scan(&owned); err != nil {
		fail(w, 503, "Cluster unavailable.")
		return true
	}
	if !owned {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if !s.allowClusterConnection(w, r, cid) {
		return true
	}
	select {
	case shardGatewaySlots <- struct{}{}:
		defer func() { <-shardGatewaySlots }()
	default:
		w.Header().Set("Retry-After", "1")
		fail(w, 429, "Sharding gateway busy. Retry with the same idempotency key.")
		return true
	}
	runtime := s.shardRuntime(cid, user)
	if len(parts) == 5 && parts[4] == "sources" && r.Method == "GET" {
		s.shardImportSources(w, r, user, cid)
		return true
	}
	if len(parts) == 4 && r.Method == "GET" {
		rows, err := s.db.Query(r.Context(), `SELECT c.id,c.policy_id,c.name,c.copies,c.generation,(SELECT count(*) FROM pollybase_shard_heads h WHERE h.collection_id=c.id AND h.revision>0 AND NOT h.deleted),(SELECT count(*) FROM pollybase_shard_buckets b WHERE b.collection_id=c.id AND b.targets IS NOT NULL),(SELECT count(*) FROM pollybase_shard_buckets b WHERE b.collection_id=c.id AND cardinality(b.retired)>0),(SELECT count(*) FROM pollybase_shard_buckets b WHERE b.collection_id=c.id AND b.last_error<>''),coalesce((SELECT array_agg(DISTINCT owner) FROM pollybase_shard_buckets b CROSS JOIN LATERAL unnest(b.owners) owner WHERE b.collection_id=c.id),'{}'::text[]),c.table_spec,(SELECT count(*) FROM pollybase_shard_heads h WHERE h.collection_id=c.id AND h.table_dirty),coalesce((SELECT array_agg(DISTINCT owner) FROM pollybase_shard_buckets b CROSS JOIN LATERAL unnest(coalesce(b.targets,b.owners)) owner WHERE b.collection_id=c.id),'{}'::text[]),coalesce((SELECT state FROM pollybase_shard_imports WHERE collection_id=c.id),''),c.rebalance_total,CASE WHEN c.rebalance_started_at IS NOT NULL AND extract(epoch FROM(now()-c.rebalance_started_at))>=3 AND (SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND targets IS NOT NULL)>0 AND c.rebalance_total-(SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND targets IS NOT NULL)>=3 THEN ceil((SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND targets IS NOT NULL)*extract(epoch FROM(now()-c.rebalance_started_at))/greatest(1,c.rebalance_total-(SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND targets IS NOT NULL)))::bigint ELSE NULL END,CASE WHEN c.table_spec IS NULL THEN 0 ELSE (SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0 AND NOT projection_clean) END,CASE WHEN (SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0 AND projection_clean)>=3 AND extract(epoch FROM(now()-(SELECT min(public_cleaned_at) FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0)))>=3 THEN ceil((SELECT count(*) FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0 AND NOT projection_clean)*extract(epoch FROM(now()-(SELECT min(public_cleaned_at) FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0)))/greatest(1,(SELECT count(*)-1 FROM pollybase_shard_buckets WHERE collection_id=c.id AND cardinality(retired)>0 AND projection_clean)))::bigint ELSE NULL END FROM pollybase_shard_collections c WHERE c.cluster_id=$1 AND `+activeShardPolicySQL+` ORDER BY c.created_at`, cid)
		if err != nil {
			fail(w, 503, "Could not load sharding runtimes.")
			return true
		}
		defer rows.Close()
		result := []map[string]any{}
		for rows.Next() {
			var id, policy, name string
			var copies int
			var generation, records, moving, retired, failed, repairing, rebalanceTotal, publicCleanup int64
			var rebalanceEta, cleanupEta *int64
			var nodes, planned []string
			var importState string
			var tableRaw []byte
			if rows.Scan(&id, &policy, &name, &copies, &generation, &records, &moving, &retired, &failed, &nodes, &tableRaw, &repairing, &planned, &importState, &rebalanceTotal, &rebalanceEta, &publicCleanup, &cleanupEta) != nil {
				fail(w, 503, "Could not read runtime status.")
				return true
			}
			result = append(result, map[string]any{"id": id, "policyId": policy, "name": name, "copies": copies, "generation": generation, "records": records, "repairingRecords": repairing, "totalBuckets": 256, "rebalanceTotal": rebalanceTotal, "rebalanceEtaSeconds": rebalanceEta, "publicCleanupBuckets": publicCleanup, "cleanupEtaSeconds": cleanupEta, "movingBuckets": moving, "retiredBuckets": retired, "failedBuckets": failed, "nodes": nodes, "plannedNodes": planned, "importState": importState, "failureDomainsVerified": false, "table": json.RawMessage(defaultTableJSON(tableRaw))})
		}
		if rows.Err() != nil {
			fail(w, 503, "Runtime status unavailable.")
			return true
		}
		respond(w, 200, map[string]any{"collections": result})
		return true
	}
	if len(parts) == 4 && r.Method == "POST" {
		var input struct {
			PolicyID string           `json:"policyId"`
			Name     string           `json:"name"`
			Nodes    []string         `json:"nodes"`
			Copies   int              `json:"copies"`
			Source   *shardImportSpec `json:"source,omitempty"`
		}
		if !strictShardJSON(w, r, &input) {
			return true
		}
		if !uuidPattern.MatchString(input.PolicyID) || !names.MatchString(input.Name) {
			fail(w, 400, "Choose a saved sharding policy and a collection name of 2–63 characters.")
			return true
		}
		var graph topologyGraph
		var raw []byte
		if err := s.db.QueryRow(r.Context(), "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); err != nil || json.Unmarshal(raw, &graph) != nil {
			fail(w, 400, "Save a sharding policy first.")
			return true
		}
		found := false
		field := "id"
		connected := map[string]bool{}
		for _, edge := range graph.Edges {
			if edge.ID == input.PolicyID && edge.Type == "sharding" && !edge.Draft {
				found = true
				for _, node := range append([]string{edge.Source, edge.Target}, edge.Targets...) {
					connected[node] = true
				}
				if edge.Settings != nil {
					if policyPartition(edge.Settings).Validate() != nil {
						fail(w, 400, "The policy partition settings are invalid.")
						return true
					}
					field = edge.Settings.Key
				}
			}
		}
		if !found {
			fail(w, 400, "Sharding policy not found in this cluster.")
			return true
		}
		for _, node := range input.Nodes {
			if !connected[node] {
				fail(w, 400, "Every shard must be connected to this policy in Topology.")
				return true
			}
			var exists bool
			if s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_database_connections WHERE id::text=$1 AND cluster_id=$2 AND user_id=$3 AND adapter<>'mongo')", node, cid, user).Scan(&exists) != nil || !exists {
				fail(w, 400, "Every shard must be a PostgreSQL database in this cluster.")
				return true
			}
		}
		if input.Source != nil {
			if !connected[input.Source.SourceID] {
				fail(w, 400, "The import database must be connected to this policy in Topology.")
				return true
			}
			if input.Source.Mode != "" && input.Source.Mode != "snapshot" && input.Source.Mode != "online" || input.Source.Mode == "online" && !input.Source.ConfirmOnline {
				fail(w, 400, "Choose a snapshot or explicitly confirm online migration and its source-write fence.")
				return true
			}
			if !uuidPattern.MatchString(input.Source.SourceID) {
				fail(w, 400, "Choose a source connection.")
				return true
			}
			conn, e := runtime.open(r.Context(), input.Source.SourceID)
			if e != nil {
				fail(w, 503, "Could not open the source connection.")
				return true
			}
			e = validateImportSpec(r.Context(), conn, input.Source)
			if e == nil && input.Source.Mode == "online" {
				var columns []string
				columns, e = onlineColumns(r.Context(), conn, *input.Source)
				if e == nil {
					actual := field
					present := false
					for _, column := range columns {
						if column == actual {
							present = true
						}
					}
					if !present && actual == "id" {
						actual = input.Source.Key
					}
					var valid bool
					e = conn.QueryRow(r.Context(), "SELECT attnotnull AND atttypid IN ('text'::regtype,'varchar'::regtype,'uuid'::regtype,'int2'::regtype,'int4'::regtype,'int8'::regtype,'numeric'::regtype,'date'::regtype,'timestamptz'::regtype) FROM pg_attribute WHERE attrelid=$1 AND attname=$2 AND NOT attisdropped", input.Source.OID, actual).Scan(&valid)
					if e == nil && !valid {
						e = errors.New("unsupported online shard column")
					}
				}
				if e != nil {
					closeShard(conn)
					fail(w, 400, "Online migration needs table ownership, writable standalone tables without foreign keys/custom triggers/generated columns, and a NOT NULL text, UUID, integer, numeric, date, or timestamp-with-timezone shard key.")
					return true
				}
			}
			closeShard(conn)
			if e != nil {
				fail(w, 400, "Select an eligible source table with a supported single-column primary key and no row-level security.")
				return true
			}
		}
		if input.Source != nil && input.Source.Relational {
			if e := runtime.reviewTableSource(r.Context(), input.Source, field, input.Nodes); e != nil {
				fail(w, 400, shardTableMessage(e))
				return true
			}
		}
		collection, err := runtime.createWithImport(r.Context(), cid, input.PolicyID, input.Name, input.Nodes, input.Copies, field, input.Source)

		if err != nil {
			fail(w, 422, shardClientMessage(err))
			return true
		}
		respond(w, 201, map[string]any{"id": collection, "mode": "api-managed-records", "existingTablesImported": false, "importQueued": input.Source != nil})
		return true
	}
	if len(parts) < 5 || !uuidPattern.MatchString(parts[4]) {
		fail(w, 404, "Collection not found.")
		return true
	}
	collection := parts[4]
	var exists bool
	if err := s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_shard_collections WHERE id=$1 AND cluster_id=$2)", collection, cid).Scan(&exists); err != nil || !exists {
		fail(w, 404, "Collection not found.")
		return true
	}
	var active bool
	activity, release, activityErr := shardActivity(r.Context(), s.db, collection)
	if activityErr != nil {
		if activityErr.Error() == "runtime is stopped" || activityErr.Error() == "runtime is stopping" {
			fail(w, 410, "This policy is stopped or stopping. Routing and management are disabled.")
		} else {
			w.Header().Set("Retry-After", "1")
			fail(w, 503, "Runtime admission unavailable. Retry with the same idempotency key.")
		}
		return true
	}
	defer release()
	r = r.WithContext(activity)
	if err := s.db.QueryRow(r.Context(), "SELECT "+activeShardPolicySQL+" FROM pollybase_shard_collections c WHERE c.id=$1 AND c.cluster_id=$2", collection, cid).Scan(&active); err != nil {
		fail(w, 503, "Could not verify policy status.")
		return true
	}
	if !active {
		fail(w, http.StatusGone, "This policy was deleted. Collection routing and management are disabled; stored database records are preserved.")
		return true
	}
	if len(parts) == 6 && parts[5] == "table" && r.Method == "POST" {
		s.configureShardTable(w, r, runtime, cid, collection)
		return true
	}
	if len(parts) == 7 && parts[5] == "table" && parts[6] == "retry" && r.Method == "POST" {
		s.retryShardTable(w, r, runtime, collection)
		return true
	}
	var importRaw []byte
	if len(parts) == 6 && parts[5] == "placement" && r.Method == "GET" {
		s.shardPlacement(w, r, runtime, collection)
		return true
	}
	var statusErr error
	importRaw, statusErr = loadShardImportStatus(r.Context(), s.db, collection)
	if statusErr != nil {
		fail(w, 503, "Import state unavailable.")
		return true
	}

	if len(parts) == 6 && parts[5] == "import" && r.Method == "GET" {
		respond(w, 200, map[string]any{"import": json.RawMessage(importRaw)})
		return true
	}
	if len(parts) == 7 && parts[5] == "import" && parts[6] == "cutover" && r.Method == "POST" {
		var input struct {
			Confirm bool `json:"confirmTraffic"`
		}
		if !strictShardJSON(w, r, &input) {
			return true
		}
		if !input.Confirm {
			fail(w, 400, "Confirm that all application traffic uses Pollybase before cutover.")
			return true
		}
		tag, err := s.db.Exec(r.Context(), "UPDATE pollybase_shard_imports SET cutover_requested=true,updated_at=now() WHERE collection_id=$1 AND mode='online' AND capture_ready AND snapshot_complete", collection)
		if err != nil {
			fail(w, 503, "Cutover request unavailable.")
			return true
		}
		if tag.RowsAffected() != 1 {
			fail(w, 409, "Wait for the online source snapshot to finish before requesting cutover.")
			return true
		}
		respond(w, 202, map[string]bool{"cutoverRequested": true})
		return true
	}
	var importState struct {
		State        string
		Mode         string
		CaptureReady bool
	}
	_ = json.Unmarshal(importRaw, &importState)
	if importState.Mode == "online" {
		if s.serveOnlineImport(w, r, runtime, collection, parts, importState.State == "succeeded", importState.CaptureReady) {
			return true
		}
		if err := s.db.QueryRow(r.Context(), "SELECT state FROM pollybase_shard_imports WHERE collection_id=$1", collection).Scan(&importState.State); err != nil {
			fail(w, 503, "Migration route unavailable.")
			return true
		}
	}
	if importState.State != "" && importState.State != "succeeded" {
		respond(w, 409, map[string]any{"error": "The source snapshot is not ready. Partial imports are unavailable.", "import": json.RawMessage(importRaw)})
		return true
	}

	if len(parts) == 6 && parts[5] == "query" && r.Method == "POST" {
		s.queryShardRecords(w, r, runtime, collection)
		return true
	}
	if len(parts) == 6 && parts[5] == "members" && r.Method == "PUT" {
		var input struct {
			Nodes      []string `json:"nodes"`
			Copies     int      `json:"copies"`
			Generation int64    `json:"generation"`
		}
		if !strictShardJSON(w, r, &input) {
			return true
		}
		for _, node := range input.Nodes {
			var allowed bool
			if s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_database_connections WHERE id::text=$1 AND cluster_id=$2 AND user_id=$3 AND adapter<>'mongo')", node, cid, user).Scan(&allowed) != nil || !allowed {
				fail(w, 400, "Every shard must belong to this cluster.")
				return true
			}
		}
		if err := runtime.rebalance(r.Context(), collection, input.Nodes, input.Copies, input.Generation); err != nil {
			fail(w, 409, shardClientMessage(err))
			return true
		}
		respond(w, 202, map[string]bool{"rebalancing": true})
		return true
	}
	if len(parts) == 6 && parts[5] == "records" && r.Method == "GET" {
		limit := 50
		if value, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil {
			limit = value
		}
		if limit < 1 || limit > 100 {
			fail(w, 400, "Limit must be 1–100.")
			return true
		}
		cursor, partition := r.URL.Query().Get("cursor"), r.URL.Query().Get("partitionKey")
		if len(cursor) > 256 || len(partition) > 256 {
			fail(w, 400, "Invalid cursor or partition key.")
			return true
		}
		rows, err := s.db.Query(r.Context(), "SELECT record_key FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key COLLATE \"C\">$2 AND revision>0 AND NOT deleted AND ($3='' OR partition_key=$3) ORDER BY record_key COLLATE \"C\" LIMIT $4", collection, cursor, partition, limit+1)
		if err != nil {
			fail(w, 503, "Record index unavailable.")
			return true
		}
		keys := []string{}
		for rows.Next() {
			var key string
			if rows.Scan(&key) != nil {
				rows.Close()
				fail(w, 503, "Record index unavailable.")
				return true
			}
			keys = append(keys, key)
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			fail(w, 503, "Record index unavailable.")
			return true
		}
		next := ""
		if len(keys) > limit {
			keys = keys[:limit]
			next = keys[len(keys)-1]
		}
		respond(w, 200, map[string]any{"keys": keys, "nextCursor": next, "snapshot": false})
		return true
	}
	if len(parts) != 7 || parts[5] != "records" {
		fail(w, 405, "Unsupported sharding action.")
		return true
	}
	key := parts[6]
	if key == "" || len(key) > 256 || strings.ContainsAny(key, "\x00\r\n") {
		fail(w, 400, "Invalid record key.")
		return true
	}
	if r.Method == "GET" {
		record, bucket, err := runtime.get(r.Context(), collection, key)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 404, "Record not found.")
			return true
		}
		if err != nil {
			fail(w, 503, "Committed record unavailable; no stale copy was returned.")
			return true
		}
		w.Header().Set("ETag", fmt.Sprintf("\"%d\"", record.revision))
		respond(w, 200, map[string]any{"key": key, "version": formatShardVersion(record.revision), "bucket": bucket, "document": json.RawMessage(record.payload)})
		return true
	}
	if r.Method != "PUT" && r.Method != "DELETE" {
		fail(w, 405, "Unsupported record action.")
		return true
	}
	requestID := r.Header.Get("Idempotency-Key")
	if len(requestID) < 8 || len(requestID) > 128 || strings.ContainsAny(requestID, "\x00\r\n") {
		fail(w, 400, "Send an Idempotency-Key of 8–128 characters and reuse it when retrying this request.")
		return true
	}
	payload := []byte("{}")
	partition := ""
	if r.Method == "PUT" {
		var input struct {
			Document     json.RawMessage `json:"document"`
			PartitionKey string          `json:"partitionKey"`
		}
		if !strictShardJSON(w, r, &input) {
			return true
		}
		var err error
		payload, err = canonicalShardDocument(input.Document)
		if err != nil || len(input.PartitionKey) > 256 || strings.ContainsAny(input.PartitionKey, "\x00\r\n") {
			fail(w, 400, "Provide a JSON object and an optional partition key of at most 256 characters.")
			return true
		}
		partition = input.PartitionKey
		if partition == "" {
			var field string
			if err := s.db.QueryRow(r.Context(), "SELECT shard_key FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&field); err != nil {
				fail(w, 503, "Collection unavailable.")
				return true
			}
			var document map[string]json.RawMessage
			_ = json.Unmarshal(payload, &document)
			if value, ok := document[field]; ok {
				var scalar any
				decoder := json.NewDecoder(strings.NewReader(string(value)))
				decoder.UseNumber()
				_ = decoder.Decode(&scalar)
				switch typed := scalar.(type) {
				case string:
					if typed == "" {
						fail(w, 400, "The shard-key field must not be empty.")
						return true
					}
					partition = typed
				case json.Number:
					partition = string(typed)
				default:
					fail(w, 400, "The shard-key field must contain a non-empty string or number.")
					return true
				}
			} else if field != "id" {
				fail(w, 400, "Document is missing the configured shard-key field.")
				return true
			}
		}
		if len(partition) > 256 || strings.ContainsAny(partition, "\x00\r\n") {
			fail(w, 400, "Invalid shard-key value.")
			return true
		}
	}
	match := strings.Trim(r.Header.Get("If-Match"), "\"")
	if match != "" {
		if _, err := strconv.ParseInt(match, 10, 64); err != nil {
			fail(w, 400, "If-Match must contain the record version returned by Pollybase.")
			return true
		}
	}
	version, bucket, err := runtime.commitWrite(r.Context(), collection, key, partition, requestID, match, payload, r.Method == "DELETE")
	if err != nil {
		status := 503
		message := shardClientMessage(err)
		if strings.HasPrefix(message, "table writes") || strings.HasPrefix(message, "row values") || strings.HasPrefix(message, "the primary key column") || strings.HasPrefix(message, "partition key must match") {
			status = 400
		}
		if strings.Contains(message, "unique constraint violated") || strings.Contains(message, "idempotency") || strings.Contains(message, "partition") || strings.Contains(message, "version changed") {
			status = 409
		}
		fail(w, status, message)
		return true
	}
	w.Header().Set("ETag", fmt.Sprintf("\"%d\"", version))
	respond(w, 200, map[string]any{"key": key, "version": formatShardVersion(version), "bucket": bucket, "committed": true})
	return true
}

func shardClientMessage(err error) string {
	message := err.Error()
	if errors.Is(err, errShardPolicyMembership) {
		return errShardPolicyMembership.Error()
	}
	if strings.HasPrefix(message, "unique constraint violated") {
		return message
	}
	for _, safe := range []string{"table uniqueness check busy; retry with the same idempotency key", "table writes must include exactly the table columns", "table writes require every column and non-null required values", "row values do not match the PostgreSQL column types", "the primary key column must match the record URL", "partition key must match the canonical shard column value", "publication outcome uncertain; retry the same idempotency key", "destination table schema differs from the source", "destination table contains rows; reconcile it explicitly before sharding", "this table is already enrolled in another policy"} {
		if message == safe {
			return message
		}
	}
	for _, safe := range []string{"range partition key must be a decimal number", "time partition key must be an ISO date or RFC3339 timestamp", "invalid partition strategy settings", "partition key must not be empty"} {
		if message == safe {
			return message
		}
	}
	for _, safe := range []string{"choose 2–16 different PostgreSQL databases and 1–3 copies, no more copies than databases", "invalid database ID", "two connections point to the same physical database; add an independent database", "shard initialization failed; the database role needs permission to create the pollybase_shards schema", "a runtime already exists for this policy or collection name", "shard membership changed; reload before applying another plan", "finish the current rebalance and retired-copy cleanup before changing membership again", "database identity changed; refusing to reuse its shard ID", "idempotency key was already used with another request", "partition keys are immutable", "concurrent insert chose another partition key; retry with the original key", "record version changed; read it and retry with its current version", "a required shard copy is unavailable; the write was not committed", "commit outcome uncertain; retry with the same idempotency key"} {
		if message == safe {
			return message
		}
	}
	return publicShardError(err)
}
