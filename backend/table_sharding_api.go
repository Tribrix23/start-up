package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"pollybase/backend/internal/sharding"
)

func (rt *shardRuntime) reviewTableSource(ctx context.Context, source *shardImportSpec, field string, nodes []string) error {
	if source == nil || !source.ConfirmMaintenance || source.Mode == "online" {
		return errors.New("table sharding requires explicit confirmation of a maintenance migration and source write freeze")
	}
	found := false
	for _, node := range nodes {
		if node == source.SourceID {
			found = true
		}
	}
	if !found {
		return errors.New("the source must be a member of this policy")
	}
	conn, e := rt.open(ctx, source.SourceID)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	if e = validateImportSpec(ctx, conn, source); e != nil {
		return e
	}
	spec, e := inspectShardTable(ctx, conn, *source, field)
	if e != nil {
		return e
	}
	source.Mode = "snapshot"
	source.Relational = true
	source.TableSpec = &spec
	return nil
}

// An empty legacy collection can be explicitly enrolled as a real table. This
// never converts or discards existing document records. The collection lock
// serializes enrollment with writes and membership changes.
func (s *server) configureShardTable(w http.ResponseWriter, r *http.Request, rt *shardRuntime, cid, collection string) {
	var input struct {
		Source *shardImportSpec `json:"source"`
		Copies int              `json:"copies"`
	}
	if !strictShardJSON(w, r, &input) {
		return
	}
	var field string
	var nodes []string
	if e := s.db.QueryRow(r.Context(), "SELECT shard_key,(SELECT array_agg(connection_id::text) FROM pollybase_shard_members WHERE collection_id=c.id) FROM pollybase_shard_collections c WHERE id=$1", collection).Scan(&field, &nodes); e != nil {
		fail(w, 503, "Table enrollment unavailable.")
		return
	}
	if _, e := validateShardPolicyMembership(r.Context(), s.db, collection, nodes); e != nil {
		fail(w, 409, shardClientMessage(e))
		return
	}
	if e := rt.reviewTableSource(r.Context(), input.Source, field, nodes); e != nil {
		fail(w, 400, shardTableMessage(e))
		return
	}
	verified, e := rt.enroll(r.Context(), nodes, input.Copies)
	if e != nil {
		fail(w, 400, shardClientMessage(e))
		return
	}
	tx, e := beginShardTransaction(r.Context(), s.db)
	if e != nil {
		fail(w, 503, "Table enrollment unavailable.")
		return
	}
	defer tx.Rollback(r.Context())
	var ignored string
	if e = tx.QueryRow(r.Context(), "SELECT id FROM pollybase_clusters WHERE id=$1 FOR UPDATE", cid).Scan(&ignored); e != nil {
		fail(w, 503, "Table enrollment unavailable.")
		return
	}
	var existing []byte
	if e = tx.QueryRow(r.Context(), "SELECT table_spec FROM pollybase_shard_collections WHERE id=$1 FOR UPDATE", collection).Scan(&existing); e != nil {
		fail(w, 503, "Table enrollment unavailable.")
		return
	}
	var busy bool
	if e = tx.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM pollybase_shard_heads WHERE collection_id=$1) OR EXISTS(SELECT 1 FROM pollybase_shard_imports WHERE collection_id=$1) OR EXISTS(SELECT 1 FROM pollybase_shard_buckets WHERE collection_id=$1 AND (targets IS NOT NULL OR cardinality(retired)>0)) OR EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$2 AND policy_id=(SELECT policy_id FROM pollybase_shard_collections WHERE id=$1))`, collection, cid).Scan(&busy); e != nil || busy || len(existing) > 0 {
		fail(w, 409, "Only an empty, active collection without an import or rebalance can enroll a table. Existing data is preserved.")
		return
	}
	// Membership might have changed during source inspection.
	var current []string
	if e = tx.QueryRow(r.Context(), "SELECT array_agg(connection_id::text ORDER BY connection_id) FROM pollybase_shard_members WHERE collection_id=$1", collection).Scan(&current); e != nil {
		fail(w, 503, "Table enrollment unavailable.")
		return
	}
	old := map[string]bool{}
	for _, n := range nodes {
		old[n] = true
	}
	if len(current) != len(nodes) {
		fail(w, 409, "Membership changed; reload first.")
		return
	}
	for _, n := range current {
		if !old[n] {
			fail(w, 409, "Membership changed; reload first.")
			return
		}
	}
	for _, node := range verified {
		var stored string
		if e = tx.QueryRow(r.Context(), "SELECT storage_id FROM pollybase_shard_members WHERE collection_id=$1 AND connection_id=$2", collection, node.ID).Scan(&stored); e != nil || stored != node.StorageID {
			fail(w, 409, "Database identity changed; enrollment blocked.")
			return
		}
	}
	if e = createTableUniqueRegistry(r.Context(), tx, collection, *input.Source.TableSpec); e != nil {
		fail(w, 503, "Could not initialize global uniqueness enforcement.")
		return
	}
	raw, _ := json.Marshal(input.Source.TableSpec)
	manifest, e := sharding.NewPlacement(collection, 256, verified, input.Copies)
	if e != nil {
		fail(w, 400, "Invalid table placement.")
		return
	}
	owners, _ := json.Marshal(manifest.Owners)
	if _, e = tx.Exec(r.Context(), "UPDATE pollybase_shard_buckets b SET owners=p.owners FROM (SELECT ordinality-1 AS bucket,ARRAY(SELECT jsonb_array_elements_text(value)) AS owners FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY) p WHERE b.collection_id=$1 AND b.bucket=p.bucket", collection, owners); e != nil {
		fail(w, 503, "Could not configure table placement.")
		return
	}
	if _, e = tx.Exec(r.Context(), "UPDATE pollybase_shard_collections SET table_spec=$2,copies=$3,generation=generation+1 WHERE id=$1", collection, raw, input.Copies); e == nil {
		_, e = tx.Exec(r.Context(), "INSERT INTO pollybase_shard_imports(id,collection_id,source_id,schema_name,table_name,key_column,source_oid,mode) VALUES($1,$2,$3,$4,$5,$6,$7,'snapshot')", id(), collection, input.Source.SourceID, input.Source.Schema, input.Source.Table, input.Source.Key, input.Source.OID)
	}
	if e != nil || tx.Commit(r.Context()) != nil {
		fail(w, 503, "Could not queue table migration.")
		return
	}
	respond(w, 202, map[string]any{"importQueued": true, "mode": "relational-table"})
}
func (s *server) retryShardTable(w http.ResponseWriter, r *http.Request, rt *shardRuntime, collection string) {
	var input struct {
		Confirm bool `json:"confirmMaintenance"`
	}
	if !strictShardJSON(w, r, &input) {
		return
	}
	if !input.Confirm {
		fail(w, 400, "Confirm the source remains frozen and applications use Pollybase.")
		return
	}
	spec, e := rt.tableSpec(r.Context(), collection)
	if e != nil || spec == nil {
		fail(w, 400, "This is not a table migration.")
		return
	}
	tag, e := s.db.Exec(r.Context(), "UPDATE pollybase_shard_imports SET state='queued',lease_token=NULL,lease_until=NULL,updated_at=now(),message='Resuming frozen-source table migration.' WHERE collection_id=$1 AND state IN ('failed','needs_review') AND (lease_until IS NULL OR lease_until<now())", collection)
	if e != nil {
		fail(w, 503, "Could not resume migration.")
		return
	}
	if tag.RowsAffected() != 1 {
		fail(w, 409, "Wait for the current migration attempt to finish.")
		return
	}
	respond(w, 202, map[string]bool{"queued": true})
}
func shardTableMessage(err error) string {
	// Only fixed application errors are returned. Driver errors include source
	// names/values, so they are deliberately reduced to a generic message.
	var driver interface{ SQLState() string }
	if errors.As(err, &driver) {
		return "Table operation failed. Check schema compatibility, privileges and database health."
	}
	return err.Error()
}
