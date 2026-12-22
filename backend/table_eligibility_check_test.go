package main

import (
	"context"
	"encoding/json"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"os"
	"testing"
	"time"
)

// Opt-in inspection of registered table metadata. Never enrolls a table,
// installs a fence, or reads application rows.
func TestRegisteredTableEligibility(t *testing.T) {
	cid := os.Getenv("POLLYBASE_CHECK_TABLE_CLUSTER")
	if cid == "" {
		t.Skip("opt-in registered table inspection")
	}
	if !uuidPattern.MatchString(cid) {
		t.Fatal("invalid cluster")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()
	db, e := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if e != nil {
		t.Fatal("control connection unavailable")
	}
	defer db.Close()
	defer closeShardPools()
	var owner, node string
	if e = db.QueryRow(ctx, "SELECT c.user_id,d.id FROM pollybase_clusters c JOIN pollybase_database_connections d ON d.cluster_id=c.id WHERE c.id=$1 AND d.name=$2", cid, os.Getenv("POLLYBASE_CHECK_TABLE_DATABASE")).Scan(&owner, &node); e != nil {
		t.Fatal("requested registration unavailable")
	}
	conn, e := (&server{db: db}).shardRuntime(cid, owner).open(ctx, node)
	if e != nil {
		t.Fatal("source connection unavailable")
	}
	defer closeShard(conn)
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if e != nil {
		t.Fatal("read-only catalog transaction unavailable")
	}
	defer tx.Rollback(ctx)
	spec := shardImportSpec{SourceID: node, Schema: os.Getenv("POLLYBASE_CHECK_TABLE_SCHEMA"), Table: os.Getenv("POLLYBASE_CHECK_TABLE_NAME"), Key: os.Getenv("POLLYBASE_CHECK_TABLE_KEY")}
	if e = validateImportSpec(ctx, tx, &spec); e != nil {
		t.Fatal(shardTableMessage(e))
	}
	checked, e := inspectShardTable(ctx, tx, spec, os.Getenv("POLLYBASE_CHECK_TABLE_SHARD_KEY"))
	if e != nil {
		t.Fatal(shardTableMessage(e))
	}
	report, _ := json.Marshal(map[string]any{"eligible": true, "schema": checked.Schema, "table": checked.Table, "globalUniqueKeys": checked.Uniques})
	t.Log(string(report))
}

func TestRegisteredTablePublication(t *testing.T) {
	cid := os.Getenv("POLLYBASE_CHECK_TABLE_CLUSTER")
	if cid == "" {
		t.Skip("opt-in table publication check")
	}
	if !uuidPattern.MatchString(cid) {
		t.Fatal("invalid cluster")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	db, e := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if e != nil {
		t.Fatal("control connection unavailable")
	}
	defer db.Close()
	defer closeShardPools()
	var collection, owner, state string
	var raw []byte
	if e = db.QueryRow(ctx, "SELECT c.id,k.user_id,i.state,c.table_spec FROM pollybase_shard_collections c JOIN pollybase_clusters k ON k.id=c.cluster_id JOIN pollybase_shard_imports i ON i.collection_id=c.id WHERE c.cluster_id=$1 AND c.table_spec->>'schema'=$2 AND c.table_spec->>'table'=$3", cid, os.Getenv("POLLYBASE_CHECK_TABLE_SCHEMA"), os.Getenv("POLLYBASE_CHECK_TABLE_NAME")).Scan(&collection, &owner, &state, &raw); e != nil {
		t.Fatal("requested table runtime unavailable")
	}
	var moving, failed, retired, dirty int
	var legacy bool
	if e = db.QueryRow(ctx, "SELECT count(*) FILTER(WHERE targets IS NOT NULL),count(*) FILTER(WHERE last_error<>''),count(*) FILTER(WHERE cardinality(retired)>0),(SELECT count(*) FROM pollybase_shard_heads WHERE collection_id=$1 AND table_dirty) FROM pollybase_shard_buckets WHERE collection_id=$1", collection).Scan(&moving, &failed, &retired, &dirty); e != nil {
		t.Fatal("rebalance metadata unavailable")
	}
	if e = db.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", tableUniqueRelation(collection)).Scan(&legacy); e != nil {
		t.Fatal("residency metadata unavailable")
	}
	t.Logf("movingBuckets=%d failedBuckets=%d retiredBuckets=%d repairingRecords=%d controlValueRegistryExists=%t", moving, failed, retired, dirty, legacy)
	var spec shardTableSpec
	if json.Unmarshal(raw, &spec) != nil {
		t.Fatal("invalid table metadata")
	}
	rows, e := db.Query(ctx, "SELECT d.id,d.name FROM pollybase_shard_members m JOIN pollybase_database_connections d ON d.id=m.connection_id WHERE m.collection_id=$1 ORDER BY d.name", collection)
	if e != nil {
		t.Fatal("members unavailable")
	}
	type member struct{ id, name string }
	members := []member{}
	for rows.Next() {
		var m member
		if rows.Scan(&m.id, &m.name) != nil {
			t.Fatal("invalid member")
		}
		members = append(members, m)
	}
	rows.Close()
	runtime := (&server{db: db}).shardRuntime(cid, owner)
	for _, member := range members {
		conn, e := runtime.open(ctx, member.id)
		if e != nil {
			t.Fatal("member unavailable")
		}
		tx, e := conn.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
		if e != nil {
			closeShard(conn)
			t.Fatal("read-only inspection unavailable")
		}
		var exists bool
		var storageState string
		var count, history int64
		e = tx.QueryRow(ctx, "SELECT state FROM pollybase_tables.registry WHERE collection_id=$1", collection).Scan(&storageState)
		if e == nil {
			e = tx.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", spec.public()).Scan(&exists)
		}
		if e == nil && exists {
			e = tx.QueryRow(ctx, "SELECT count(*) FROM "+spec.public()).Scan(&count)
		}
		if e == nil {
			e = tx.QueryRow(ctx, "SELECT count(*) FROM "+tableQualified(collection, "h_")).Scan(&history)
		}
		_ = tx.Rollback(ctx)
		closeShard(conn)
		if e != nil {
			t.Fatal("publication metadata unavailable")
		}
		report, _ := json.Marshal(map[string]any{"database": member.name, "migrationState": state, "storageState": storageState, "publicTableExists": exists, "rowCount": count, "historyVersions": history})
		t.Log(string(report))
	}
}
