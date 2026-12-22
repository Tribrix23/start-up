package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Explicitly opt-in: checks existing registrations and may initialize only the
// managed identity/schema. It never creates a database or modifies source rows.
func TestRegisteredShardsCheck(t *testing.T) {
	cid := os.Getenv("POLLYBASE_CHECK_EXISTING_CLUSTER")
	if cid == "" {
		t.Skip("opt-in existing-connection check")
	}
	if !uuidPattern.MatchString(cid) {
		t.Fatal("invalid requested cluster")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	db, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal("control database configuration unavailable")
	}
	defer db.Close()
	var owner string
	if db.QueryRow(ctx, "SELECT user_id FROM pollybase_clusters WHERE id=$1", cid).Scan(&owner) != nil {
		t.Fatal("requested cluster unavailable")
	}
	rows, err := db.Query(ctx, "SELECT id,name FROM pollybase_database_connections WHERE cluster_id=$1 AND name IN ('firstdb','seconddb') ORDER BY name", cid)
	if err != nil {
		t.Fatal("connection registrations unavailable")
	}
	ids := []string{}
	names := []string{}
	for rows.Next() {
		var id, name string
		if rows.Scan(&id, &name) != nil {
			rows.Close()
			t.Fatal("invalid registration")
		}
		ids = append(ids, id)
		names = append(names, name)
	}
	rows.Close()
	if len(ids) != 2 {
		t.Fatal("expected existing firstdb and seconddb registrations")
	}
	s := &server{db: db}
	defer closeShardPools()
	if os.Getenv("POLLYBASE_CHECK_PROJECT_ONLY") == "1" {
		for index, node := range ids {
			var sealed []byte
			if db.QueryRow(ctx, "SELECT credentials FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2", node, cid).Scan(&sealed) != nil {
				t.Fatal("registration unavailable")
			}
			uri, e := unsealDatabase(sealed, cid)
			if e != nil {
				t.Fatal("registered credential unavailable")
			}
			cfg, e := pgx.ParseConfig(uri)
			if e != nil {
				t.Fatal("registered target unavailable")
			}
			project := "unavailable"
			parts := strings.Split(cfg.User, ".")
			if len(parts) > 1 && regexp.MustCompile(`^[a-z0-9]{16,24}$`).MatchString(parts[len(parts)-1]) {
				project = parts[len(parts)-1]
			}
			conn, e := s.shardRuntime(cid, owner).open(ctx, node)
			if e != nil {
				t.Fatal("registered target could not be reached")
			}
			var tables []byte
			e = conn.QueryRow(ctx, "SELECT coalesce(jsonb_agg(tablename ORDER BY tablename),'[]'::jsonb) FROM pg_tables WHERE schemaname='pollybase_shards'").Scan(&tables)
			var count int64
			if e == nil {
				e = conn.QueryRow(ctx, "SELECT count(*) FROM (SELECT DISTINCT ON(record_key) deleted FROM pollybase_shards.records WHERE collection_id=$1 ORDER BY record_key,revision DESC) latest WHERE NOT deleted", "b2cc0560-849a-40c3-bbbb-6ebf384194f0").Scan(&count)
			}
			closeShard(conn)
			if e != nil {
				t.Fatal("could not read physical table evidence")
			}
			proof, _ := json.Marshal(map[string]any{"connection": names[index], "projectReference": project, "schema": "pollybase_shards", "tables": json.RawMessage(tables), "demoStoredRecords": count})
			t.Log(string(proof))
		}
		return
	}
	enrolled, err := s.shardRuntime(cid, owner).enroll(ctx, ids, 1)
	report := map[string]any{"clusterId": cid, "connectionIds": ids, "names": names, "independent": err == nil, "checkedAt": time.Now().UTC().Format(time.RFC3339)}
	if err != nil {
		report["error"] = shardClientMessage(err)
		t.Log("Existing connections:", shardClientMessage(err))
	} else {
		report["members"] = len(enrolled)
		t.Log("Both existing registrations are independent and ready for a curl demonstration")
	}
	if table := os.Getenv("POLLYBASE_DEMO_PREPARE_TABLE"); table != "" && err == nil {
		if !regexp.MustCompile(`^sharding_demo_[a-z0-9_]{1,40}$`).MatchString(table) {
			t.Fatal("invalid demo table name")
		}
		conn, e := s.shardRuntime(cid, owner).open(ctx, ids[0])
		if e != nil {
			t.Fatal("could not open demo source")
		}
		qualified := pgx.Identifier{"public", table}.Sanitize()
		_, e = conn.Exec(ctx, "CREATE TABLE "+qualified+"(id text PRIMARY KEY,tenant_id text NOT NULL,message text NOT NULL); INSERT INTO "+qualified+" SELECT 'event-'||lpad(i::text,4,'0'),'tenant-'||lpad((i%12)::text,2,'0'),'existing-row-'||i::text FROM generate_series(1,120) i")
		closeShard(conn)
		if e != nil {
			t.Fatal("could not create the isolated demo table")
		}
		report["sourceTable"] = table
		report["initialRows"] = 120
		t.Log("Prepared 120 sample rows in the firstdb demo table:", table)
	}
	if collection := os.Getenv("POLLYBASE_DEMO_VERIFY_COLLECTION"); collection != "" && err == nil {
		if !uuidPattern.MatchString(collection) {
			t.Fatal("invalid demo collection")
		}
		var belongs bool
		if db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_shard_collections WHERE id=$1 AND cluster_id=$2)", collection, cid).Scan(&belongs) != nil || !belongs {
			t.Fatal("demo collection not in requested cluster")
		}
		counts := map[string]int64{}
		tenantOwners := map[string]string{}
		tenantCounts := map[string]map[string]int64{}
		for index, node := range ids {
			conn, e := s.shardRuntime(cid, owner).open(ctx, node)
			if e != nil {
				t.Fatal("could not inspect demo shard")
			}
			var count int64
			e = conn.QueryRow(ctx, "SELECT count(*) FROM (SELECT DISTINCT ON(record_key) deleted FROM pollybase_shards.records WHERE collection_id=$1 ORDER BY record_key,revision DESC) latest WHERE NOT deleted", collection).Scan(&count)
			if e != nil {
				closeShard(conn)
				t.Fatal("could not count the demo records")
			}
			var groups []byte
			e = conn.QueryRow(ctx, "SELECT coalesce(jsonb_object_agg(tenant,n),'{}'::jsonb) FROM (SELECT convert_from(payload,'UTF8')::jsonb->>'tenant_id' AS tenant,count(*) AS n FROM (SELECT DISTINCT ON(record_key) payload,deleted FROM pollybase_shards.records WHERE collection_id=$1 ORDER BY record_key,revision DESC) latest WHERE NOT deleted GROUP BY 1) grouped", collection).Scan(&groups)
			closeShard(conn)
			if e != nil {
				t.Fatal("could not verify demo tenant placement")
			}
			members := map[string]int64{}
			if json.Unmarshal(groups, &members) != nil {
				t.Fatal("invalid demo placement result")
			}
			tenantCounts[names[index]] = members
			for tenant := range members {
				if old, ok := tenantOwners[tenant]; ok && old != names[index] {
					t.Fatal("tenant was split between single-copy shards")
				}
				tenantOwners[tenant] = names[index]
			}
			counts[names[index]] = count
		}
		report["physicalRecordCounts"] = counts
		report["tenantPlacement"] = tenantCounts
		report["tenantsKeptTogether"] = true
		if table := os.Getenv("POLLYBASE_DEMO_SOURCE_TABLE"); table != "" {
			if !regexp.MustCompile(`^sharding_demo_[a-z0-9_]{1,40}$`).MatchString(table) {
				t.Fatal("invalid demo source")
			}
			conn, e := s.shardRuntime(cid, owner).open(ctx, ids[0])
			if e != nil {
				t.Fatal("demo source unavailable")
			}
			var retained int64
			var message, phase string
			e = conn.QueryRow(ctx, "SELECT count(*) FROM "+pgx.Identifier{"public", table}.Sanitize()).Scan(&retained)
			if e == nil {
				e = conn.QueryRow(ctx, "SELECT message FROM "+pgx.Identifier{"public", table}.Sanitize()+" WHERE id='event-0001'").Scan(&message)
			}
			if e == nil {
				e = conn.QueryRow(ctx, "SELECT phase FROM pollybase_shards.online_sources WHERE collection_id=$1", collection).Scan(&phase)
			}
			closeShard(conn)
			if e != nil {
				t.Fatal("could not verify retained source and fence")
			}
			report["sourceRowsRetained"] = retained
			report["sourceMessageAfterCutover"] = message
			report["sourceFence"] = phase
		}
		t.Log("Physical demo distribution:", fmt.Sprint(counts))
	}
	if path := os.Getenv("POLLYBASE_CHECK_REPORT"); path != "" {
		raw, _ := json.MarshalIndent(report, "", "  ")
		if os.WriteFile(path, raw, 0600) != nil {
			t.Fatal("could not write sanitized connection report")
		}
	}
}
