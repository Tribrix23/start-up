package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5/pgconn"
	"net/http/httptest"
	"pollybase/backend/internal/sharding"
	"strings"
	"sync"
	"testing"
	"time"
)

type rejectUniqueStage struct{ shardConnection }

func (c rejectUniqueStage) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if strings.HasPrefix(sql, `INSERT INTO "pollybase_tables"."h_`) {
		return pgconn.CommandTag{}, errors.New("fixture stage failure")
	}
	return c.shardConnection.Exec(ctx, sql, args...)
}

func exerciseTableUniqueness(t *testing.T, ctx context.Context, s *server, rt *shardRuntime, collection string, call func(string, string, any, string) *httptest.ResponseRecorder) {
	t.Helper()
	document := func(key string, email any, team string, handle string, tag any) map[string]any {
		return map[string]any{"id": key, "name": "fixture", "email": email, "team": json.Number(team), "handle": handle, "tag": tag}
	}
	put := func(key string, email any, team, handle string, tag any, request string) (int64, error) {
		raw, _ := json.Marshal(document(key, email, team, handle, tag))
		version, _, e := rt.commitWrite(ctx, collection, key, key, request, "", raw, false)
		return version, e
	}
	conflict := func(e error) {
		t.Helper()
		if e == nil || !strings.Contains(e.Error(), "unique constraint violated") {
			t.Fatal("duplicate unique value accepted", e)
		}
	}
	// Choose a different physical owner from the original row: this cannot be
	// protected by either member's local uniqueness check alone.
	owner := func(key string) string {
		bucket, e := sharding.BucketForKey(collection, 256, []byte(key))
		if e != nil {
			t.Fatal(e)
		}
		var node string
		if e = s.db.QueryRow(ctx, "SELECT owners[1] FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2", collection, bucket).Scan(&node); e != nil {
			t.Fatal(e)
		}
		return node
	}
	original := owner("a")
	other := ""
	for n := 0; n < 1000; n++ {
		candidate := fmt.Sprint("cross-", n)
		if owner(candidate) != original {
			other = candidate
			break
		}
	}
	if other == "" {
		t.Fatal("different owner fixture unavailable")
	}
	response := call("PUT", "/"+collection+"/records/"+other, map[string]any{"document": document(other, "a@fixture.invalid", "9", other, other)}, "unique-cross-shard")
	if response.Code != 409 || !strings.Contains(response.Body.String(), "enroll_users_email_key") {
		t.Fatal("cross-shard duplicate not rejected clearly", response.Code, response.Body.String())
	}
	if _, e := put("null-1", nil, "2", "null-1", "null-1", "unique-null-one"); e != nil {
		t.Fatal(e)
	}
	if _, e := put("null-2", nil, "3", "null-2", "null-2", "unique-null-two"); e != nil {
		t.Fatal("ordinary UNIQUE rejected multiple nulls", e)
	}
	_, e := put("null-tag", "fresh@fixture.invalid", "4", "null-tag", nil, "unique-null-not-distinct")
	conflict(e)
	_, e = put("numeric-tuple", "fresh@fixture.invalid", "1.000", "a", "numeric-tuple", "unique-composite-decimal")
	conflict(e)
	if _, e = put("a", "a-new@fixture.invalid", "1", "a", nil, "unique-update-owner"); e != nil {
		t.Fatal(e)
	}
	version, e := put(other, "a@fixture.invalid", "9", other, other, "unique-reuse-after-update")
	if e != nil {
		t.Fatal("old unique value not released on update", e)
	}
	retry, e := put(other, "a@fixture.invalid", "9", other, other, "unique-reuse-after-update")
	if e != nil || retry != version {
		t.Fatal("unique retry changed receipt", e)
	}
	_, e = put("a", "b@fixture.invalid", "1", "a", nil, "unique-failed-update")
	conflict(e)
	_, e = put("probe", "a-new@fixture.invalid", "5", "probe", "probe", "unique-original-still-held")
	conflict(e)
	if _, _, e = rt.commitWrite(ctx, collection, other, "", "unique-delete-owner", "", []byte("{}"), true); e != nil {
		t.Fatal(e)
	}
	if _, e = put("reused", "a@fixture.invalid", "10", "reused", "reused", "unique-reuse-after-delete"); e != nil {
		t.Fatal("old unique value not released on delete", e)
	}
	// Failure before commit rolls back the global reservation together with the
	// record head and operation receipt, even after reservation has succeeded.
	failing := *rt
	failing.open = func(ctx context.Context, node string) (shardConnection, error) {
		conn, e := rt.open(ctx, node)
		if e != nil {
			return nil, e
		}
		return rejectUniqueStage{conn}, nil
	}
	raw, _ := json.Marshal(document("failed", "rollback@fixture.invalid", "12", "failed", "failed"))
	if _, _, e = failing.commitWrite(ctx, collection, "failed", "failed", "unique-remote-failure", "", raw, false); e == nil {
		t.Fatal("stage failure acknowledged")
	}
	if _, e = put("after-failure", "rollback@fixture.invalid", "13", "after-failure", "after-failure", "unique-reservation-rollback"); e != nil {
		t.Fatal("failed write leaked a uniqueness reservation", e)
	}
	// Concurrent requests target both owners, retrying bounded busy admission.
	var wg sync.WaitGroup
	results := make(chan error, 8)
	for n := 0; n < 8; n++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			key := fmt.Sprint("race-", n)
			var e error
			for attempt := 0; attempt < 100; attempt++ {
				_, e = put(key, "race@fixture.invalid", fmt.Sprint(30+n), key, key, "unique-race-"+key)
				if e == nil || !strings.Contains(e.Error(), "uniqueness check busy") {
					break
				}
				time.Sleep(10 * time.Millisecond)
			}
			results <- e
		}(n)
	}
	wg.Wait()
	close(results)
	winners := 0
	for e := range results {
		if e == nil {
			winners++
		} else {
			conflict(e)
		}
	}
	if winners != 1 {
		t.Fatal("concurrent duplicate winners", winners)
	}
	// Composite key equality is enforced by PostgreSQL numeric comparison, not
	// differing JSON spellings. Neither migration nor rebalance releases claims.
	spec, e := rt.tableSpec(ctx, collection)
	if e != nil || len(spec.Uniques) != 3 {
		t.Fatal("source uniqueness definitions not retained", e)
	}
	for _, node := range []string{spec.SourceID} {
		conn, e := rt.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		var preserved bool
		e = conn.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=$1::regclass AND conname='enroll_users_email_key')", tableQualified(collection, "original_")).Scan(&preserved)
		closeShard(conn)
		if e != nil || !preserved {
			t.Fatal("source unique constraint was removed", e)
		}
	}
	// New writes never create value registries in the control database.
	var localValues bool
	if e = s.db.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", tableUniqueRelation(collection)).Scan(&localValues); e != nil || localValues {
		t.Fatal("unique values retained in control database", e)
	}
	// Simulate a pre-upgrade registry containing only disposable fixture data;
	// transfer it, verify its native constraints still work, and purge the copy.
	remote, e := rt.open(ctx, spec.SourceID)
	if e != nil {
		t.Fatal(e)
	}
	rows, e := remote.Query(ctx, "SELECT to_jsonb(t) FROM "+remoteTableUniqueRelation(collection)+" t")
	if e != nil {
		t.Fatal(e)
	}
	fixtures := [][]byte{}
	for rows.Next() {
		var raw []byte
		if e = rows.Scan(&raw); e != nil {
			break
		}
		fixtures = append(fixtures, raw)
	}
	if e == nil {
		e = rows.Err()
	}
	rows.Close()
	closeShard(remote)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.db.Exec(ctx, "CREATE TABLE "+tableUniqueRelation(collection)+"(_pb_key text PRIMARY KEY,email varchar(100),team numeric(12,2),handle text,tag text)"); e != nil {
		t.Fatal(e)
	}
	for _, raw := range fixtures {
		if _, e = s.db.Exec(ctx, "INSERT INTO "+tableUniqueRelation(collection)+" SELECT * FROM jsonb_populate_record(NULL::"+tableUniqueRelation(collection)+",$1::jsonb)", string(raw)); e != nil {
			t.Fatal(e)
		}
	}
	if e = s.migrateTableUniqueResidency(ctx); e != nil {
		t.Fatal("legacy unique residency migration", e)
	}
	if e = s.db.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", tableUniqueRelation(collection)).Scan(&localValues); e != nil || localValues {
		t.Fatal("legacy value registry not purged", e)
	}
	_, e = put("after-upgrade-duplicate", "a-new@fixture.invalid", "99", "upgrade", "upgrade", "unique-after-residency-upgrade")
	conflict(e)
	// Included columns do not participate in uniqueness. Unsupported predicates
	// and comparison expressions must be rejected, never silently ignored.
	conn, e := rt.open(ctx, spec.SourceID)
	if e != nil {
		t.Fatal(e)
	}
	defer closeShard(conn)
	if _, e = conn.Exec(ctx, "CREATE TABLE public.unique_catalog_fixture(id integer PRIMARY KEY,email varchar(100)); CREATE UNIQUE INDEX unique_catalog_fixture_email ON public.unique_catalog_fixture(email) INCLUDE(id)"); e != nil {
		t.Fatal(e)
	}
	fixture := shardImportSpec{Schema: "public", Table: "unique_catalog_fixture", Key: "id", SourceID: spec.SourceID}
	if e = validateImportSpec(ctx, conn, &fixture); e != nil {
		t.Fatal(e)
	}
	checked, e := inspectShardTable(ctx, conn, fixture, "id")
	if e != nil || len(checked.Uniques) != 1 || len(checked.Uniques[0].Columns) != 1 || checked.Uniques[0].Columns[0] != "email" {
		t.Fatal("included column changed uniqueness", e)
	}
	for _, definition := range []string{"(lower(email))", "(email) WHERE email IS NOT NULL", "(email varchar_pattern_ops)"} {
		if _, e = conn.Exec(ctx, "DROP INDEX public.unique_catalog_fixture_email; CREATE UNIQUE INDEX unique_catalog_fixture_email ON public.unique_catalog_fixture"+definition); e != nil {
			t.Fatal(e)
		}
		if _, e = inspectShardTable(ctx, conn, fixture, "id"); e == nil || !strings.Contains(e.Error(), "requires a separate migration") {
			t.Fatal("unsupported unique semantics accepted", definition, e)
		}
	}
}
