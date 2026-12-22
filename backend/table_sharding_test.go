package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

func exerciseTableSharding(t *testing.T, ctx context.Context, s *server, cid, user string, nodes []string, call func(string, string, any, string) *httptest.ResponseRecorder) {
	t.Helper()
	rt := s.shardRuntime(cid, user)
	for i, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		_, e = conn.Exec(ctx, `CREATE TABLE public."Hello"(id bigint PRIMARY KEY,name text,enabled boolean NOT NULL,balance numeric(12,2));`)
		if e == nil && i == 0 {
			_, e = conn.Exec(ctx, `INSERT INTO public."Hello" SELECT n,'user-'||n,true,n/10.0 FROM generate_series(1,96)n`)
		}
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
	}
	policy := id()
	var raw []byte
	var graph topologyGraph
	if e := s.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); e != nil {
		t.Fatal(e)
	}
	_ = json.Unmarshal(raw, &graph)
	graph.Edges = append(graph.Edges, topologyEdge{ID: policy, Name: "Real Hello", Type: "sharding", Source: nodes[0], Target: nodes[1]})
	raw, _ = json.Marshal(graph)
	if _, e := s.db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2,revision=revision+1 WHERE cluster_id=$1", cid, raw); e != nil {
		t.Fatal(e)
	}
	// A populated destination is rejected without changing either table.
	dest, e := rt.open(ctx, nodes[1])
	if e != nil {
		t.Fatal(e)
	}
	_, e = dest.Exec(ctx, `INSERT INTO public."Hello" VALUES(1000,'existing destination',true,0)`)
	closeShard(dest)
	if e != nil {
		t.Fatal(e)
	}
	src, e := rt.open(ctx, nodes[0])
	if e != nil {
		t.Fatal(e)
	}
	review := shardImportSpec{SourceID: nodes[0], Schema: "public", Table: "Hello", Key: "id"}
	if e = validateImportSpec(ctx, src, &review); e != nil {
		t.Fatal(e)
	}
	reviewed, e := inspectShardTable(ctx, src, review, "id")
	closeShard(src)
	if e != nil {
		t.Fatal(e)
	}
	if e = rt.prepareTableMember(ctx, id(), nodes[1], reviewed, false); e == nil {
		t.Fatal("populated destination overwritten")
	}
	dest, e = rt.open(ctx, nodes[1])
	if e != nil {
		t.Fatal(e)
	}
	_, e = dest.Exec(ctx, `DELETE FROM public."Hello" WHERE id=1000`)
	closeShard(dest)
	if e != nil {
		t.Fatal("rejected enrollment froze destination", e)
	}
	// Simulate provider-wide default grants: table enrollment must not inherit them.
	for _, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		_, e = conn.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS pollybase_tables; ALTER DEFAULT PRIVILEGES IN SCHEMA pollybase_tables GRANT SELECT ON TABLES TO PUBLIC")
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
	}
	source := map[string]any{"sourceId": nodes[0], "schema": "public", "table": "Hello", "key": "id", "mode": "snapshot", "relational": true, "confirmMaintenance": true}
	response := call("POST", "", map[string]any{"policyId": policy, "name": "Real Hello", "nodes": nodes[:2], "copies": 1, "source": source}, "")
	if response.Code != 201 {
		t.Fatal("real table setup", response.Code, response.Body.String())
	}
	var created struct{ ID string }
	_ = json.Unmarshal(response.Body.Bytes(), &created)
	collection := created.ID
	if response := call("GET", "/"+collection+"/records/1", nil, ""); response.Code != 409 {
		t.Fatal("partial table exposed", response.Code)
	}
	preparing := call("GET", "/"+collection+"/placement", nil, "")
	if preparing.Code != 200 || !strings.Contains(preparing.Body.String(), `"status":"preparing"`) {
		t.Fatal("unprepared table reported as unavailable", preparing.Code, preparing.Body.String())
	}
	var job string
	token := id()
	if e := s.db.QueryRow(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE collection_id=$1 RETURNING id", collection, token).Scan(&job); e != nil {
		t.Fatal(e)
	}
	// A private staging table must never be reported as an existing public table.
	for _, node := range nodes[:2] {
		if e := rt.prepareTableMember(ctx, collection, node, reviewed, node == reviewed.SourceID); e != nil {
			t.Fatal(e)
		}
	}
	staging := call("GET", "/"+collection+"/placement", nil, "")
	if staging.Code != 200 || !strings.Contains(staging.Body.String(), `"status":"staging"`) || !strings.Contains(staging.Body.String(), `"publicReady":false`) {
		t.Fatal("staging location misreported", staging.Code, staging.Body.String())
	}
	// Simulate interruption after a checkpoint, with a public row lost after
	// publication. Tables must be visible before completion, and resume must
	// repair the checkpoint prefix rather than trusting applied markers alone.
	for _, node := range nodes[:2] {
		if e := rt.activateTableMember(ctx, collection, node, reviewed); e != nil {
			t.Fatal(e)
		}
	}
	preview := call("GET", "/"+collection+"/placement", nil, "")
	if preview.Code != 200 || !strings.Contains(preview.Body.String(), `"publicReady":true`) {
		t.Fatal("migration preview not public", preview.Body.String())
	}
	importCtx := context.WithValue(ctx, tableImportOperation{}, true)
	for _, key := range []string{"1", "10"} {
		conn, err := rt.open(ctx, nodes[0])
		if err != nil {
			t.Fatal(err)
		}
		var raw []byte
		err = conn.QueryRow(ctx, "SELECT to_jsonb(t) FROM "+tableQualified(collection, "original_")+" t WHERE id::text=$1", key).Scan(&raw)
		closeShard(conn)
		if err != nil {
			t.Fatal(err)
		}
		if _, _, err = rt.commitWrite(importCtx, collection, key, key, "table-import:"+shardDigest([]byte(key)), "0", raw, false); err != nil {
			t.Fatal(err)
		}
	}
	if _, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET imported=2,table_cursor='10' WHERE id=$1", job); e != nil {
		t.Fatal(e)
	}
	visible := 0
	for _, node := range nodes[:2] {
		conn, err := rt.open(ctx, node)
		if err != nil {
			t.Fatal(err)
		}
		var n int
		err = conn.QueryRow(ctx, `SELECT count(*) FROM public."Hello"`).Scan(&n)
		visible += n
		if err == nil {
			tx, beginErr := conn.BeginTx(ctx, pgx.TxOptions{})
			if beginErr != nil {
				t.Fatal(beginErr)
			}
			_, err = tx.Exec(ctx, "SELECT set_config('pollybase.table_writer',$1,true)", collection)
			if err == nil {
				_, err = tx.Exec(ctx, `DELETE FROM public."Hello" WHERE id=1`)
			}
			if err == nil {
				err = tx.Commit(ctx)
			} else {
				_ = tx.Rollback(ctx)
			}
		}
		closeShard(conn)
		if err != nil {
			t.Fatal(err)
		}
	}
	if visible != 2 {
		t.Fatal("partial rows invisible", visible)
	}
	if response := call("GET", "/"+collection+"/records/1", nil, ""); response.Code != 409 {
		t.Fatal("partial application access allowed", response.Code)
	}
	if e := s.executeShardImport(ctx, cid, user, collection, job, token, shardImportSpec{}); e != nil {
		t.Fatal("typed migration", e)
	}
	status, e := loadShardImportStatus(ctx, s.db, collection)
	if e != nil {
		t.Fatal(e)
	}
	var progress struct {
		State, Phase        string
		Imported, TotalRows int64
		EtaSeconds          *int64
	}
	if json.Unmarshal(status, &progress) != nil || progress.State != "succeeded" || progress.Phase != "managed" || progress.Imported != 96 || progress.TotalRows != 96 || progress.EtaSeconds != nil {
		t.Fatal("completed migration progress incorrect", string(status))
	}
	if _, e = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',phase='copying',imported=32,total_rows=108,copy_start_rows=90,copy_started_at=now()-interval '10 seconds' WHERE collection_id=$1", collection); e != nil {
		t.Fatal(e)
	}
	status, e = loadShardImportStatus(ctx, s.db, collection)
	if e != nil {
		t.Fatal(e)
	}
	progress.EtaSeconds = nil
	if json.Unmarshal(status, &progress) != nil || progress.Imported != 96 || progress.EtaSeconds == nil || *progress.EtaSeconds < 19 || *progress.EtaSeconds > 30 {
		t.Fatal("measured ETA or live row count incorrect", string(status))
	}
	if _, e = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET copy_start_rows=95 WHERE collection_id=$1", collection); e != nil {
		t.Fatal(e)
	}
	status, e = loadShardImportStatus(ctx, s.db, collection)
	if e != nil {
		t.Fatal(e)
	}
	progress.EtaSeconds = nil
	if json.Unmarshal(status, &progress) != nil || progress.EtaSeconds != nil {
		t.Fatal("ETA fabricated before enough samples", string(status))
	}
	if _, e = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='succeeded',phase='managed',imported=96,total_rows=96 WHERE collection_id=$1", collection); e != nil {
		t.Fatal(e)
	}
	// Simulate loss of the final activation response and a restarted worker.
	token = id()
	if _, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE collection_id=$1", collection, token); e != nil {
		t.Fatal(e)
	}
	if e := s.executeShardImport(ctx, cid, user, collection, job, token, shardImportSpec{}); e != nil {
		t.Fatal("resume after activation response loss", e)
	}
	spec, e := rt.tableSpec(ctx, collection)
	if e != nil || spec == nil {
		t.Fatal("table config missing", e)
	}
	total := int64(0)
	nonempty := 0
	for _, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		var count, legacy int64
		var exposed bool
		e = conn.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid='public."Hello"'::regclass AND a.grantee=0 AND a.privilege_type='SELECT')`).Scan(&exposed)
		if e != nil || exposed {
			t.Fatal("provider defaults exposed typed rows", e)
		}
		e = conn.QueryRow(ctx, `SELECT count(*) FROM public."Hello"`).Scan(&count)
		if e == nil {
			e = conn.QueryRow(ctx, "SELECT count(*) FROM pollybase_shards.records WHERE collection_id=$1", collection).Scan(&legacy)
		}
		closeShard(conn)
		if e != nil || legacy != 0 {
			t.Fatal("table rows used JSON storage", e, legacy)
		}
		total += count
		if count > 0 {
			nonempty++
		}
	}
	if total != 96 || nonempty != 2 {
		t.Fatal("rows not split between real tables", total, nonempty)
	}
	original, e := rt.open(ctx, nodes[0])
	if e != nil {
		t.Fatal(e)
	}
	var preserved int
	e = original.QueryRow(ctx, "SELECT count(*) FROM "+tableQualified(collection, "original_")).Scan(&preserved)
	closeShard(original)
	if e != nil || preserved != 96 {
		t.Fatal("original source not preserved", e, preserved)
	}
	// Complete typed CRUD, deterministic routing, retries and column validation.
	// Loss of a public projection must be detected separately from preparation.
	// Recreate only the missing registered table, then republish committed typed
	// history even if applied markers still claim those revisions were published.
	lost, err := rt.open(ctx, nodes[1])
	if err != nil {
		t.Fatal(err)
	}
	_, err = lost.Exec(ctx, `DROP TABLE public."Hello"`)
	closeShard(lost)
	if err != nil {
		t.Fatal(err)
	}
	missing := call("GET", "/"+collection+"/placement", nil, "")
	if missing.Code != 200 || !strings.Contains(missing.Body.String(), `"status":"missing"`) {
		t.Fatal("missing public table misreported", missing.Body.String())
	}
	s.repairMissingTableProjections(ctx)
	for attempt := 0; attempt < 8; attempt++ {
		s.repairTablePublication(ctx)
	}
	lost, err = rt.open(ctx, nodes[1])
	if err != nil {
		t.Fatal(err)
	}
	var repaired int
	err = lost.QueryRow(ctx, `SELECT count(*) FROM public."Hello"`).Scan(&repaired)
	closeShard(lost)
	if err != nil || repaired == 0 {
		t.Fatal("public projection not recovered from customer history", err)
	}
	var dirty int
	if err = s.db.QueryRow(ctx, "SELECT count(*) FROM pollybase_shard_heads WHERE collection_id=$1 AND table_dirty", collection).Scan(&dirty); err != nil || dirty != 0 {
		t.Fatal("projection repair did not finish", dirty, err)
	}
	payload := []byte(`{"id":97,"name":"new user","enabled":true,"balance":12.34}`)
	version, _, e := rt.commitWrite(ctx, collection, "97", "97", "typed-put-97", "0", payload, false)
	if e != nil {
		t.Fatal("typed insert", e)
	}
	again, _, e := rt.commitWrite(ctx, collection, "97", "97", "typed-put-97", "0", payload, false)
	if e != nil || again != version {
		t.Fatal("typed retry", e)
	}
	row, _, e := rt.get(ctx, collection, "97")
	if e != nil {
		t.Fatal("typed get", e)
	}
	var object map[string]any
	_ = json.Unmarshal(row.payload, &object)
	if object["name"] != "new user" {
		t.Fatal("typed row changed", object)
	}
	if _, _, e = rt.commitWrite(ctx, collection, "97", "97", "typed-bad-row", "", []byte(`{"id":97,"unknown":"x"}`), false); e == nil {
		t.Fatal("unknown/missing columns accepted")
	}
	if _, _, e = rt.commitWrite(ctx, collection, "98", "98", "typed-wrong-pk", "", payload, false); e == nil {
		t.Fatal("primary key mismatch accepted")
	}
	update := []byte(`{"id":97,"name":"changed","enabled":false,"balance":20.50}`)
	if _, _, e = rt.commitWrite(ctx, collection, "97", "97", "typed-update-97", formatShardVersion(version), update, false); e != nil {
		t.Fatal("typed update", e)
	}
	physical := 0
	for _, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		var n int
		e = conn.QueryRow(ctx, `SELECT count(*) FROM public."Hello" WHERE id=97 AND name='changed' AND NOT enabled AND balance=20.50`).Scan(&n)
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
		physical += n
	}
	if physical != 1 {
		t.Fatal("acknowledged typed update not in real table", physical)
	}

	// A remote failure after the control commit must return an uncertain outcome;
	// persisted repair and the original idempotency key recover exactly one row.
	for _, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		_, e = conn.Exec(ctx, `CREATE FUNCTION public.reject_fixture_row() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id=98 THEN RAISE EXCEPTION 'fixture outage'; END IF; RETURN NEW; END;$$; CREATE TRIGGER reject_fixture_row BEFORE INSERT OR UPDATE ON public."Hello" FOR EACH ROW EXECUTE FUNCTION public.reject_fixture_row()`)
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
	}
	uncertain := []byte(`{"id":98,"name":"recover me","enabled":true,"balance":1.00}`)
	if _, _, e = rt.commitWrite(ctx, collection, "98", "98", "typed-uncertain-98", "0", uncertain, false); e == nil || e.Error() != "publication outcome uncertain; retry the same idempotency key" {
		t.Fatal("publication failure acknowledged", e)
	}
	for _, node := range nodes[:2] {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		_, e = conn.Exec(ctx, `DROP TRIGGER reject_fixture_row ON public."Hello"; DROP FUNCTION public.reject_fixture_row()`)
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
	}
	s.repairTablePublication(ctx)
	if _, _, e = rt.commitWrite(ctx, collection, "98", "98", "typed-uncertain-98", "0", uncertain, false); e != nil {
		t.Fatal("durable publication retry", e)
	}
	if _, _, e = rt.commitWrite(ctx, collection, "98", "", "typed-delete-98", "", []byte("{}"), true); e != nil {
		t.Fatal(e)
	}

	if e = rt.rebalance(ctx, collection, nodes, 1, 1); e == nil {
		t.Fatal("unwired table member accepted")
	}
	thirdUnchanged, e := rt.open(ctx, nodes[2])
	if e != nil {
		t.Fatal(e)
	}
	var thirdTableCreated bool
	e = thirdUnchanged.QueryRow(ctx, `SELECT to_regclass('public."Hello"') IS NOT NULL`).Scan(&thirdTableCreated)
	closeShard(thirdUnchanged)
	if e != nil || thirdTableCreated {
		t.Fatal("unwired table member mutated before rejection", thirdTableCreated, e)
	}
	graph = wireShardTestDatabase(t, ctx, s, cid, policy, nodes[2])
	// Add a third ordinary PostgreSQL database and exercise the real copy worker.
	if e = rt.rebalance(ctx, collection, nodes, 1, 1); e != nil {
		t.Fatal("typed rebalance plan", e)
	}
	drain := func() {
		for bucket := 0; bucket < 256; bucket++ {
			var owners, targets []string
			e = s.db.QueryRow(ctx, "SELECT owners,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2", collection, bucket).Scan(&owners, &targets)
			if e != nil {
				t.Fatal(e)
			}
			if len(targets) == 0 {
				continue
			}
			for attempt := 0; attempt < 8; attempt++ {
				token := id()
				var cursor string
				e = s.db.QueryRow(ctx, "UPDATE pollybase_shard_buckets SET lease_token=$3,lease_until=now()+interval '2 minutes' WHERE collection_id=$1 AND bucket=$2 RETURNING cursor", collection, bucket, token).Scan(&cursor)
				if e != nil {
					t.Fatal(e)
				}
				e = rt.copyShardBatch(ctx, shardJob{collection: collection, cluster: cid, user: user, bucket: bucket, owners: owners, targets: targets, token: token, cursor: cursor})
				if e != nil {
					t.Fatal("typed rebalance copy", e)
				}
				var moving bool
				_ = s.db.QueryRow(ctx, "SELECT targets IS NOT NULL FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2", collection, bucket).Scan(&moving)
				if !moving {
					break
				}
				if attempt == 7 {
					t.Fatal("typed rebalance did not finish")
				}
			}
		}
	}
	drain()
	for n := 1; n <= 97; n++ {
		if _, _, e = rt.get(ctx, collection, fmt.Sprint(n)); e != nil {
			t.Fatal("typed row lost after rebalance", n, e)
		}
	}
	third, e := rt.open(ctx, nodes[2])
	if e != nil {
		t.Fatal(e)
	}
	var moved int
	e = third.QueryRow(ctx, `SELECT count(*) FROM public."Hello"`).Scan(&moved)
	closeShard(third)
	if e != nil || moved == 0 {
		t.Fatal("new database has no real rows", moved, e)
	}
	if _, _, e = rt.commitWrite(ctx, collection, "97", "", "typed-delete-97", "", []byte("{}"), true); e != nil {
		t.Fatal("typed delete", e)
	}
	if _, _, e = rt.get(ctx, collection, "97"); e != pgx.ErrNoRows {
		t.Fatal("deleted row returned", e)
	}
	// A completed one-copy move must remove public duplicates immediately, while
	// old immutable versions remain available for an in-flight pre-cutover read.
	var oldKey, oldDigest, oldOwner string
	var oldRevision int64
	if e = s.db.QueryRow(ctx, "SELECT h.record_key,h.revision,h.digest,b.retired[1] FROM pollybase_shard_heads h JOIN pollybase_shard_buckets b USING(collection_id,bucket) WHERE h.collection_id=$1 AND h.revision>0 AND NOT h.deleted AND cardinality(b.retired)>0 LIMIT 1", collection).Scan(&oldKey, &oldRevision, &oldDigest, &oldOwner); e != nil {
		t.Fatal("old read fixture", e)
	}
	for step := 0; step < 512; step++ {
		cleaned, err := s.cleanRetiredPublicProjection(ctx)
		if err != nil {
			t.Fatal("prompt retired public cleanup", err)
		}
		if !cleaned {
			break
		}
		if step == 511 {
			t.Fatal("public cleanup failed to converge")
		}
	}
	seen := map[int]bool{}
	publicTotal := 0
	for _, node := range nodes {
		conn, err := rt.open(ctx, node)
		if err != nil {
			t.Fatal(err)
		}
		rows, err := conn.Query(ctx, `SELECT id FROM public."Hello"`)
		if err != nil {
			t.Fatal(err)
		}
		for rows.Next() {
			var key int
			if err = rows.Scan(&key); err != nil {
				t.Fatal(err)
			}
			if seen[key] {
				t.Fatal("one-copy public row remains on multiple shards")
			}
			seen[key] = true
			publicTotal++
		}
		err = rows.Err()
		rows.Close()
		closeShard(conn)
		if err != nil {
			t.Fatal(err)
		}
	}
	if publicTotal != 96 {
		t.Fatal("prompt cleanup lost rows", publicTotal)
	}
	if _, e = rt.readCopies(ctx, collection, oldKey, oldRevision, oldDigest, []string{oldOwner}); e != nil {
		t.Fatal("public move broke pre-cutover immutable read", e)
	}
	// Only private history waits for the grace period and owner checks.

	for bucket := 0; bucket < 256; bucket++ {
		var retired, owners []string
		token := id()
		e = s.db.QueryRow(ctx, "UPDATE pollybase_shard_buckets SET retire_after=now()-interval '1 second',lease_token=$3,lease_until=now()+interval '2 minutes' WHERE collection_id=$1 AND bucket=$2 RETURNING retired,owners", collection, bucket, token).Scan(&retired, &owners)
		if e != nil {
			t.Fatal(e)
		}
		if len(retired) > 0 {
			if e = rt.cleanRetiredShard(ctx, shardJob{collection: collection, cluster: cid, user: user, bucket: bucket, retired: retired, owners: owners, token: token}); e != nil {
				t.Fatal("typed retired cleanup", e)
			}
		}
	}
	total = 0
	for _, node := range nodes {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		var n int64
		e = conn.QueryRow(ctx, `SELECT count(*) FROM public."Hello"`).Scan(&n)
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
		total += n
	}
	if total != 96 {
		t.Fatal("typed cleanup left duplicate or missing rows", total)
	}
	// The same typed table path supports mirrored placement, not just one-copy splitting.
	if e = rt.rebalance(ctx, collection, nodes, 2, 2); e != nil {
		t.Fatal("typed mirror plan", e)
	}
	drain()
	rows, e := s.db.Query(ctx, "SELECT h.record_key,b.owners FROM pollybase_shard_heads h JOIN pollybase_shard_buckets b USING(collection_id,bucket) WHERE h.collection_id=$1 AND h.revision>0 AND NOT h.deleted", collection)
	if e != nil {
		t.Fatal(e)
	}
	type routed struct {
		key    string
		owners []string
	}
	checks := []routed{}
	for rows.Next() {
		var r routed
		if e = rows.Scan(&r.key, &r.owners); e != nil {
			t.Fatal(e)
		}
		checks = append(checks, r)
	}
	rows.Close()
	for _, r := range checks {
		if len(r.owners) != 2 {
			t.Fatal("typed mirror owner count", r)
		}
		for _, node := range r.owners {
			conn, e := rt.open(ctx, node)
			if e != nil {
				t.Fatal(e)
			}
			var found bool
			e = conn.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM public."Hello" WHERE id::text=$1)`, r.key).Scan(&found)
			closeShard(conn)
			if e != nil || !found {
				t.Fatal("missing real mirrored row", r.key, e)
			}
		}
	}
	// Existing empty document runtimes have an explicit, non-destructive table enrollment path.
	extraPolicy := id()
	raw = nil
	if e = s.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); e != nil {
		t.Fatal(e)
	}
	_ = json.Unmarshal(raw, &graph)
	graph.Edges = append(graph.Edges, topologyEdge{ID: extraPolicy, Name: "Empty table enrollment", Type: "sharding", Source: nodes[0], Target: nodes[1]})
	raw, _ = json.Marshal(graph)
	if _, e = s.db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2,revision=revision+1 WHERE cluster_id=$1", cid, raw); e != nil {
		t.Fatal(e)
	}
	seed, e := rt.open(ctx, nodes[0])
	if e != nil {
		t.Fatal(e)
	}
	_, e = seed.Exec(ctx, `CREATE TABLE public.enroll_users(id text PRIMARY KEY,name text,email varchar(100) UNIQUE,team numeric(12,2),handle text,tag text,UNIQUE(team,handle),UNIQUE NULLS NOT DISTINCT(tag)); INSERT INTO public.enroll_users VALUES('a','Alice','a@fixture.invalid',1,'a',NULL),('b','Bob','b@fixture.invalid',1,'b','b')`)
	closeShard(seed)
	if e != nil {
		t.Fatal(e)
	}
	empty, e := rt.create(ctx, cid, extraPolicy, "empty-enrollment", nodes[:2], 2)
	if e != nil {
		t.Fatal(e)
	}
	converted := call("POST", "/"+empty+"/table", map[string]any{"copies": 1, "source": map[string]any{"sourceId": nodes[0], "schema": "public", "table": "enroll_users", "key": "id", "mode": "snapshot", "relational": true, "confirmMaintenance": true}}, "")
	if converted.Code != 202 {
		t.Fatal("empty collection enrollment", converted.Code, converted.Body.String())
	}
	var copyCount int
	if e = s.db.QueryRow(ctx, "SELECT copies FROM pollybase_shard_collections WHERE id=$1", empty).Scan(&copyCount); e != nil || copyCount != 1 {
		t.Fatal("empty enrollment copy count", copyCount, e)
	}
	token = id()
	if e = s.db.QueryRow(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE collection_id=$1 RETURNING id", empty, token).Scan(&job); e != nil {
		t.Fatal(e)
	}
	if e = s.executeShardImport(ctx, cid, user, empty, job, token, shardImportSpec{}); e != nil {
		t.Fatal("converted real table migration", e)
	}
	if _, _, e = rt.get(ctx, empty, "a"); e != nil {
		t.Fatal("converted table read", e)
	}
	exerciseTableUniqueness(t, ctx, s, rt, empty, call)
	// A table selector must switch independent collections, never replace the
	// previous table's heads, data or retry receipts under an existing endpoint.
	secondSource, err := rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	_, err = secondSource.Exec(ctx, `CREATE TABLE public.another_table(id text PRIMARY KEY,name text); INSERT INTO public.another_table VALUES('new-table-row','separate fixture')`)
	closeShard(secondSource)
	if err != nil {
		t.Fatal(err)
	}
	secondSpec := &shardImportSpec{SourceID: nodes[0], Schema: "public", Table: "another_table", Key: "id", Mode: "snapshot", Relational: true, ConfirmMaintenance: true}
	if err = rt.reviewTableSource(ctx, secondSpec, "id", nodes[:2]); err != nil {
		t.Fatal(err)
	}
	secondID, err := rt.createWithImport(ctx, cid, extraPolicy, "another table", nodes[:2], 1, "id", secondSpec)
	if err != nil {
		t.Fatal("multiple tables under one policy", err)
	}
	secondToken := id()
	var secondJob string
	if err = s.db.QueryRow(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE collection_id=$1 RETURNING id", secondID, secondToken).Scan(&secondJob); err != nil {
		t.Fatal(err)
	}
	if err = s.executeShardImport(ctx, cid, user, secondID, secondJob, secondToken, shardImportSpec{}); err != nil {
		t.Fatal("second policy table migration", err)
	}
	if _, _, err = rt.get(ctx, empty, "a"); err != nil {
		t.Fatal("changing table lost previous endpoint", err)
	}
	if _, _, err = rt.get(ctx, secondID, "new-table-row"); err != nil {
		t.Fatal("second table not queryable", err)
	}
	listing := call("GET", "", nil, "")
	if listing.Code != 200 || !strings.Contains(listing.Body.String(), secondID) || !strings.Contains(listing.Body.String(), empty) {
		t.Fatal("table selector collections missing", listing.Body.String())
	}

}
