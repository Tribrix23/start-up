package main

import (
	"context"
	"encoding/json"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"os"
	"strings"
	"testing"
	"time"
)

func TestNativeSQLReadinessGuards(t *testing.T) {
	table := nativeTable{Schema: "public", Name: "events", OID: 10, Kind: "r", Owner: true, Primary: true, Definition: "fixture", Columns: []nativeColumn{{Name: "device_id", Type: "bigint", NotNull: true, Primary: true, UniqueSafe: true, Builtin: true}}}
	report := nativeReport{Installed: true, Version: "14.2.0", Workers: 2, Coordinator: true, Online: true, Logical: true, WorkerTLS: true, Tables: []nativeTable{table}, Blockers: []string{}}
	ready := makeNativePlan(id(), report, "public", "events", "device_id", 32)
	if !ready.Ready || ready.Fingerprint == "" {
		t.Fatal("valid native table rejected", ready)
	}
	cases := []struct {
		name   string
		change func(*nativeReport)
	}{
		{"RLS", func(r *nativeReport) { r.Tables[0].RLS = true }},
		{"foreign key", func(r *nativeReport) { r.Tables[0].ForeignKeys = 1 }},
		{"trigger", func(r *nativeReport) { r.Tables[0].Triggers = 1 }},
		{"dependent view", func(r *nativeReport) { r.Tables[0].Dependents = 1 }},
		{"missing ownership", func(r *nativeReport) { r.Tables[0].Owner = false }},
		{"missing key", func(r *nativeReport) { r.Tables[0].Primary = false }},
		{"unsafe uniqueness", func(r *nativeReport) { r.Tables[0].Columns[0].UniqueSafe = false }},
		{"already managed", func(r *nativeReport) { r.Tables[0].Managed = true }},
		{"no engine", func(r *nativeReport) { r.Blockers = []string{"Citus is not installed"} }},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			encoded, _ := json.Marshal(report)
			var copy nativeReport
			json.Unmarshal(encoded, &copy)
			test.change(&copy)
			if makeNativePlan("node", copy, "public", "events", "device_id", 32).Ready {
				t.Fatal("unsafe plan accepted")
			}
		})
	}
	if makeNativePlan("node", report, "auth", "users", "id", 32).Ready {
		t.Fatal("system schema accepted")
	}
	changed := report
	changed.Version = "14.3"
	if makeNativePlan(ready.ConnectionID, changed, "public", "events", "device_id", 32).Fingerprint == ready.Fingerprint {
		t.Fatal("engine change did not invalidate plan")
	}
}

func TestNativeSQLCatalogReadOnly(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	schema := "native_fixture_" + strings.ReplaceAll(id(), "-", "")
	if _, err = pool.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	if _, err = pool.Exec(ctx, "CREATE TABLE "+schema+".events(device_id bigint NOT NULL,event_id bigint NOT NULL,value text,PRIMARY KEY(device_id,event_id));INSERT INTO "+schema+".events VALUES(1,1,'original')"); err != nil {
		t.Fatal(err)
	}
	connection, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer connection.Release()
	report, err := inspectNativeSQL(ctx, connection.Conn())
	if err != nil {
		t.Fatal("catalog inspection", err)
	}
	found := false
	for _, table := range report.Tables {
		if table.Schema == schema && table.Name == "events" {
			found = true
			if table.SuggestedKey != "device_id" {
				t.Fatal("incorrect key selection", table)
			}
		}
	}
	if !found {
		t.Fatal("application table not discovered")
	}
	if !report.Installed {
		if len(report.Blockers) == 0 || makeNativePlan("node", report, schema, "events", "device_id", 32).Ready {
			t.Fatal("ordinary PostgreSQL advertised as a native cluster")
		}
	}
	var value string
	if err = pool.QueryRow(ctx, "SELECT value FROM "+schema+".events WHERE device_id=1 AND event_id=1").Scan(&value); err != nil || value != "original" {
		t.Fatal("inspection changed data")
	}
}

// This test is intentionally skipped without a real Citus coordinator. The
// Docker SQL test command supplies a verified-TLS development URL privately.
func TestNativeCitusIntegration(t *testing.T) {
	raw := os.Getenv("TEST_CITUS_URL")
	if raw == "" {
		t.Skip("TEST_CITUS_URL not set; real native SQL integration not executed")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	conn, err := pgx.Connect(ctx, raw)
	if err != nil {
		t.Fatal("Citus TLS connection failed")
	}
	defer conn.Close(ctx)
	schema := "native_citus_fixture_" + strings.ReplaceAll(id(), "-", "")
	qualified := pgx.Identifier{schema, "events"}.Sanitize()
	if _, err = conn.Exec(ctx, "CREATE SCHEMA "+pgx.Identifier{schema}.Sanitize()+";CREATE TABLE "+qualified+"(device_id bigint NOT NULL,event_id bigint NOT NULL,value bigint NOT NULL,PRIMARY KEY(device_id,event_id));INSERT INTO "+qualified+" SELECT n%10,n,n FROM generate_series(1,1000)n"); err != nil {
		t.Fatal(err)
	}
	defer conn.Exec(context.Background(), "DROP SCHEMA "+pgx.Identifier{schema}.Sanitize()+" CASCADE")
	report, err := inspectNativeSQL(ctx, conn)
	if err != nil {
		t.Fatal(err)
	}
	plan := makeNativePlan("fixture", report, schema, "events", "device_id", 32)
	if !plan.Ready {
		t.Fatal("Citus fixture not ready", plan.Blockers)
	}
	if err = applyNativeDistribution(ctx, conn, report, schema, "events", "device_id", 32, id()); err != nil {
		t.Fatal("native conversion", err)
	}
	var count, total int64
	if err = conn.QueryRow(ctx, "SELECT count(*),sum(value) FROM "+qualified).Scan(&count, &total); err != nil || count != 1000 || total != 500500 {
		t.Fatal("existing SQL data changed", err, count, total)
	}
	var placements int
	if err = conn.QueryRow(ctx, "SELECT count(DISTINCT p.groupid) FROM pg_dist_shard s JOIN pg_dist_placement p USING(shardid) WHERE s.logicalrelid=$1::regclass AND p.shardstate=1", qualified).Scan(&placements); err != nil || placements < 2 {
		t.Fatal("rows were not distributed across workers", err)
	}
}

func TestNativeWorkerTLS(t *testing.T) {
	if !nativeTLSVerified("sslmode=verify-full sslrootcert=/certs/ca.crt") {
		t.Fatal("valid worker TLS rejected")
	}
	for _, value := range []string{"sslmode=require", "sslmode=verify-full sslmode=disable", "application_name='x sslmode=verify-full x'", ""} {
		if nativeTLSVerified(value) {
			t.Fatal("unverified worker TLS accepted")
		}
	}
}
