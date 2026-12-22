package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A local-only verified-TLS wire proxy lets the production connector exercise
// real PostgreSQL SQL, transactions and concurrent migrations in temporary DBs.
func shardTLSProxy(t *testing.T, upstream string) (string, string) {
	t.Helper()
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	cert := &x509.Certificate{SerialNumber: big.NewInt(2), Subject: pkix.Name{CommonName: "Shard integration fixture"}, NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign | x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}}
	der, err := x509.CreateCertificate(rand.Reader, cert, cert, public, private)
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "shard-ca.pem")
	if err = os.WriteFile(path, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0600); err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { listener.Close() })
	go func() {
		for {
			client, e := listener.Accept()
			if e != nil {
				return
			}
			go func() {
				defer client.Close()
				client.SetDeadline(time.Now().Add(4 * time.Minute))
				prefix := make([]byte, 8)
				if _, e = io.ReadFull(client, prefix); e != nil || !bytes.Equal(prefix, []byte{0, 0, 0, 8, 4, 210, 22, 47}) {
					return
				}
				if _, e = client.Write([]byte{'S'}); e != nil {
					return
				}
				secure := tls.Server(client, &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: private}}})
				if secure.Handshake() != nil {
					return
				}
				remote, e := net.DialTimeout("tcp", upstream, 3*time.Second)
				if e != nil {
					return
				}
				defer remote.Close()
				done := make(chan struct{})
				go func() { _, _ = io.Copy(remote, secure); close(done) }()
				_, _ = io.Copy(secure, remote)
				remote.Close()
				client.Close()
				<-done
			}()
		}
	}()
	return listener.Addr().String(), path
}

func TestShardingLiveRuntime(t *testing.T) {
	raw := os.Getenv("TEST_DATABASE_URL")
	if raw == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Minute)
	defer cancel()
	admin, err := pgxpool.New(ctx, raw)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	schema := "pollybase_shard_test_" + strings.ReplaceAll(id(), "-", "")
	if _, err = admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(context.Background(), "DROP SCHEMA "+schema+" CASCADE")
	config, err := pgxpool.ParseConfig(raw)
	if err != nil {
		t.Fatal(err)
	}
	config.ConnConfig.RuntimeParams["search_path"] = schema
	db, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	defer closeActivityPool(db)
	if _, err = db.Exec(ctx, schemaSQL); err != nil {
		t.Fatal(err)
	}
	upstream := net.JoinHostPort(config.ConnConfig.Host, fmt.Sprint(config.ConnConfig.Port))
	address, ca := shardTLSProxy(t, upstream)
	t.Setenv("DATABASE_ALLOWED_CIDRS", "127.0.0.1/32")
	t.Setenv("DATABASE_CA_FILE", ca)
	t.Setenv("DATABASE_ENCRYPTION_KEY", strings.Repeat("a1", 32))
	remoteNames := []string{}
	defer func() {
		for _, name := range remoteNames {
			_, _ = admin.Exec(context.Background(), "DROP DATABASE "+pgx.Identifier{name}.Sanitize()+" WITH (FORCE)")
		}
	}()
	owner, other, cid, policy := id(), id(), id(), id()
	for _, user := range []string{owner, other} {
		if _, err = db.Exec(ctx, "INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')", user, user+"@example.invalid"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'shard-fixture','Developer','unused','Custom','Personal')", cid, owner); err != nil {
		t.Fatal(err)
	}
	defer closeShardPools()
	nodeIDs := []string{id(), id(), id()}
	for index, node := range nodeIDs {
		name := "pollybase_shard_fixture_" + strings.ReplaceAll(id(), "-", "")
		if _, err = admin.Exec(ctx, "CREATE DATABASE "+pgx.Identifier{name}.Sanitize()); err != nil {
			t.Fatal(err)
		}
		remoteNames = append(remoteNames, name)
		upstreamConfig := config.ConnConfig.Copy()
		upstreamConfig.Database = name
		upstreamConfig.RuntimeParams = map[string]string{}
		connection, e := pgx.ConnectConfig(ctx, upstreamConfig)
		if e != nil {
			t.Fatal(e)
		}
		if _, e = connection.Exec(ctx, "CREATE TABLE application_data(id int PRIMARY KEY,value text);INSERT INTO application_data VALUES(1,'original')"); e != nil {
			t.Fatal(e)
		}
		connection.Close(ctx)
		uri := url.URL{Scheme: "postgresql", Host: address, Path: "/" + name, User: url.UserPassword(config.ConnConfig.User, config.ConnConfig.Password)}
		sealed, e := sealDatabase(uri.String(), cid)
		if e != nil {
			t.Fatal(e)
		}
		if _, err = db.Exec(ctx, "INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials) VALUES($1,$2,$3,$4,'postgres',$5,$6,$7)", node, cid, owner, fmt.Sprint("db-", index), address, name, sealed); err != nil {
			t.Fatal(err)
		}
	}
	graph := topologyGraph{Positions: map[string]topologyPoint{}, Edges: []topologyEdge{{ID: policy, Source: nodeIDs[0], Target: nodeIDs[1], Type: "sharding", Name: "Live shards"}}}
	encoded, _ := json.Marshal(graph)
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_cluster_topologies(cluster_id,graph) VALUES($1,$2)", cid, string(encoded)); err != nil {
		t.Fatal(err)
	}
	svc := &server{db, "http://localhost:3000", make(chan struct{}, 2)}
	runtime := svc.shardRuntime(cid, owner)
	cookie := strings.Repeat("c", 64)
	sum := sha256.Sum256([]byte(cookie))
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')", owner, hex.EncodeToString(sum[:])); err != nil {
		t.Fatal(err)
	}
	call := func(method, path string, body any, request string) *httptest.ResponseRecorder {
		encoded, _ := json.Marshal(body)
		req := httptest.NewRequest(method, "/api/clusters/"+cid+"/sharding"+path, bytes.NewReader(encoded))
		req.Header.Set("Cookie", "pollybase_session="+cookie)
		req.Header.Set("Origin", svc.origin)
		req.Header.Set("Content-Type", "application/json")
		if request != "" {
			req.Header.Set("Idempotency-Key", request)
		}
		w := httptest.NewRecorder()
		svc.handle(w, req)
		return w
	}
	if denied := call("POST", "", map[string]any{"policyId": policy, "name": "unconnected-shards", "nodes": nodeIDs, "copies": 1}, ""); denied.Code != 400 {
		t.Fatal("unconnected database accepted for setup", denied.Code, denied.Body.String())
	}
	if denied := call("POST", "", map[string]any{"policyId": policy, "name": "unconnected-source", "nodes": nodeIDs[:2], "copies": 1, "source": map[string]any{"sourceId": nodeIDs[2], "schema": "public", "table": "application_data", "key": "id"}}, ""); denied.Code != 400 {
		t.Fatal("unconnected import database accepted", denied.Code, denied.Body.String())
	}
	created := call("POST", "", map[string]any{"policyId": policy, "name": "live-records", "nodes": nodeIDs[:2], "copies": 1}, "")
	if created.Code != 201 {
		_, diagnostic := runtime.create(ctx, cid, policy, "live-records", nodeIDs[:2], 1)
		t.Fatal("create", created.Code, created.Body.String(), diagnostic)
	}
	var result struct {
		ID string `json:"id"`
	}
	if json.Unmarshal(created.Body.Bytes(), &result) != nil || result.ID == "" {
		t.Fatal("missing collection")
	}
	collection := result.ID
	nativeRequest := httptest.NewRequest("GET", "/api/clusters/"+cid+"/sql-sharding?connectionId="+nodeIDs[0], nil)
	nativeRequest.Header.Set("Cookie", "pollybase_session="+cookie)
	nativeResponse := httptest.NewRecorder()
	svc.handle(nativeResponse, nativeRequest)
	if nativeResponse.Code != 200 {
		t.Fatal("native readiness on ordinary PostgreSQL", nativeResponse.Code, nativeResponse.Body.String())
	}
	var native nativeReport
	if json.Unmarshal(nativeResponse.Body.Bytes(), &native) != nil || native.Installed || len(native.Blockers) == 0 {
		t.Fatal("ordinary member advertised as a native SQL coordinator")
	}
	plan := makeNativePlan(nodeIDs[0], native, "public", "application_data", "id", 32)
	if plan.Ready {
		t.Fatal("unsafe ordinary PostgreSQL conversion allowed")
	}
	nativeInput, _ := json.Marshal(map[string]any{"connectionId": nodeIDs[0], "schema": "public", "table": "application_data", "column": "id", "shardCount": 32, "fingerprint": plan.Fingerprint})
	nativeRequest = httptest.NewRequest("POST", "/api/clusters/"+cid+"/sql-sharding/jobs", bytes.NewReader(nativeInput))
	nativeRequest.Header.Set("Cookie", "pollybase_session="+cookie)
	nativeRequest.Header.Set("Origin", svc.origin)
	nativeRequest.Header.Set("Content-Type", "application/json")
	nativeResponse = httptest.NewRecorder()
	svc.handle(nativeResponse, nativeRequest)
	if nativeResponse.Code != 409 {
		t.Fatal("ordinary PostgreSQL conversion was not blocked", nativeResponse.Code)
	}
	var nativeJobs int
	if err = db.QueryRow(ctx, "SELECT count(*) FROM pollybase_native_sql_jobs WHERE cluster_id=$1", cid).Scan(&nativeJobs); err != nil || nativeJobs != 0 {
		t.Fatal("unsupported native conversion queued a job", err)
	}

	for i := 0; i < 36; i++ {
		key := fmt.Sprintf("record-%03d", i)
		response := call("PUT", "/"+collection+"/records/"+key, map[string]any{"document": map[string]any{"value": i}, "partitionKey": fmt.Sprint("device-", i)}, "insert-"+key)
		if response.Code != 200 {
			t.Fatal("put", response.Code, response.Body.String())
		}
	}
	readToken := "pb_dev_" + strings.Repeat("d", 64)
	readHash := sha256.Sum256([]byte(readToken))
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_cluster_api_keys(cluster_id,user_id,name,environment,prefix,token_hash,scopes) VALUES($1,$2,'read fixture','development','pb_dev_fixture',$3,ARRAY['gateway:read'])", cid, owner, hex.EncodeToString(readHash[:])); err != nil {
		t.Fatal(err)
	}
	tokenRequest := httptest.NewRequest("GET", "/api/clusters/"+cid+"/sharding/"+collection+"/records/record-000", nil)
	tokenRequest.Header.Set("Authorization", "Bearer "+readToken)
	tokenResponse := httptest.NewRecorder()
	svc.handle(tokenResponse, tokenRequest)
	if tokenResponse.Code != 200 {
		t.Fatal("gateway read key", tokenResponse.Code, tokenResponse.Body.String())
	}
	tokenRequest = httptest.NewRequest("PUT", "/api/clusters/"+cid+"/sharding/"+collection+"/records/record-000", strings.NewReader("{}"))
	tokenRequest.Header.Set("Authorization", "Bearer "+readToken)
	tokenResponse = httptest.NewRecorder()
	svc.handle(tokenResponse, tokenRequest)
	if tokenResponse.Code != 403 {
		t.Fatal("read key gained write access")
	}
	tokenRequest = httptest.NewRequest("GET", "/api/clusters/"+id()+"/sharding/"+collection+"/records/record-000", nil)
	tokenRequest.Header.Set("Authorization", "Bearer "+readToken)
	tokenResponse = httptest.NewRecorder()
	svc.handle(tokenResponse, tokenRequest)
	if tokenResponse.Code != 403 {
		t.Fatal("cross-cluster key isolation")
	}
	first := call("GET", "/"+collection+"/records/record-000", nil, "")
	if first.Code != 200 {
		t.Fatal("get", first.Code, first.Body.String())
	}
	replay := call("PUT", "/"+collection+"/records/record-000", map[string]any{"document": map[string]any{"value": 0}, "partitionKey": "device-0"}, "insert-record-000")
	if replay.Code != 200 {
		t.Fatal("idempotent retry", replay.Body.String())
	}
	// Concurrent retries must not create new logical records or revisions.
	var burst sync.WaitGroup
	outcomes := make(chan *httptest.ResponseRecorder, 32)
	for n := 0; n < 32; n++ {
		burst.Add(1)
		go func() {
			defer burst.Done()
			outcomes <- call("PUT", "/"+collection+"/records/record-000", map[string]any{"document": map[string]any{"value": 0}, "partitionKey": "device-0"}, "insert-record-000")
		}()
	}
	burst.Wait()
	close(outcomes)
	for response := range outcomes {
		if response.Code == 429 {
			if response.Header().Get("Retry-After") != "1" {
				t.Fatal("overload did not advise retry")
			}
			continue
		}
		if response.Code != 200 || response.Body.String() != replay.Body.String() {
			t.Fatal("concurrent retry changed receipt", response.Code, response.Body.String())
		}
	}
	afterBurst := call("GET", "/"+collection+"/records/record-000", nil, "")
	if afterBurst.Code != 200 || afterBurst.Body.String() != first.Body.String() {
		t.Fatal("concurrent retry changed record version", afterBurst.Body.String())
	}
	// Admission control is deterministic and releases capacity after overload.
	func() {
		for n := 0; n < cap(shardGatewaySlots); n++ {
			shardGatewaySlots <- struct{}{}
		}
		defer func() {
			for n := 0; n < cap(shardGatewaySlots); n++ {
				<-shardGatewaySlots
			}
		}()
		response := call("GET", "/"+collection+"/records/record-000", nil, "")
		if response.Code != 429 || response.Header().Get("Retry-After") != "1" {
			t.Fatal("gateway overload was not retryable", response.Code)
		}
	}()
	conflict := call("PUT", "/"+collection+"/records/record-000", map[string]any{"document": map[string]any{"value": 999}}, "insert-record-000")
	if conflict.Code != 409 {
		t.Fatal("idempotency mismatch accepted")
	}
	deniedMember := call("PUT", "/"+collection+"/members", map[string]any{"nodes": nodeIDs, "copies": 2, "generation": 1}, "")
	if deniedMember.Code != 409 || !strings.Contains(deniedMember.Body.String(), "connected to this policy") {
		t.Fatal("unwired member accepted", deniedMember.Code, deniedMember.Body.String())
	}
	var unchanged int
	if e := db.QueryRow(ctx, "SELECT count(*) FROM pollybase_shard_members WHERE collection_id=$1", collection).Scan(&unchanged); e != nil || unchanged != 2 {
		t.Fatal("rejected membership changed runtime", unchanged, e)
	}
	assertPlannedMembers := func(want []string) {
		t.Helper()
		response := call("GET", "", nil, "")
		var body struct {
			Collections []struct {
				ID           string
				PlannedNodes []string
			}
		}
		if response.Code != 200 || json.Unmarshal(response.Body.Bytes(), &body) != nil {
			t.Fatal("planned membership status", response.Body.String())
		}
		for _, item := range body.Collections {
			if item.ID == collection {
				if len(item.PlannedNodes) != len(want) {
					t.Fatal("wrong planned members", item.PlannedNodes, want)
				}
				found := map[string]bool{}
				for _, node := range item.PlannedNodes {
					found[node] = true
				}
				for _, node := range want {
					if !found[node] {
						t.Fatal("missing planned member", node)
					}
				}
				return
			}
		}
		t.Fatal("planned runtime missing")
	}
	assertPlannedMembers(nodeIDs[:2])
	graph = wireShardTestDatabase(t, ctx, svc, cid, policy, nodeIDs[2])
	// Connecting a database alone must not initialize it or change the table plan.
	assertPlannedMembers(nodeIDs[:2])
	moved := call("PUT", "/"+collection+"/members", map[string]any{"nodes": nodeIDs, "copies": 2, "generation": 1}, "")
	if moved.Code != 202 {
		t.Fatal("rebalance", moved.Code, moved.Body.String())
	}
	// The accepted plan includes the new database before any bucket has cut over.
	assertPlannedMembers(nodeIDs)
	// Changes after migration starts are copied to both the active and desired sets.
	for i := 0; i < 12; i++ {
		key := fmt.Sprintf("record-%03d", i)
		response := call("PUT", "/"+collection+"/records/"+key, map[string]any{"document": map[string]any{"value": i + 1000}}, "update-"+key)
		if response.Code != 200 {
			t.Fatal("write during migration", response.Body.String())
		}
	}
	deleted := call("DELETE", "/"+collection+"/records/record-035", nil, "delete-record-035")
	if deleted.Code != 200 {
		t.Fatal("delete during migration", deleted.Body.String())
	}
	var hotBucket int
	if err = db.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key='record-000'", collection).Scan(&hotBucket); err != nil {
		t.Fatal(err)
	}
	raced := false
	jobs := 0
	for {
		job, e := svc.claimShardJob(ctx)
		if errorsIsNoRows(e) {
			break
		}
		if e != nil {
			t.Fatal(e)
		}
		jobs++
		if jobs > 600 {
			t.Fatal("migration did not converge")
		}
		if job.bucket == hotBucket && !raced {
			raced = true
			failing := *runtime
			badTarget := job.targets[len(job.targets)-1]
			failing.open = func(ctx context.Context, node string) (shardConnection, error) {
				if node == badTarget {
					return nil, fmt.Errorf("fixture interrupted copy")
				}
				return runtime.open(ctx, node)
			}
			if e = failing.copyShardBatch(ctx, job); e == nil {
				t.Fatal("copy unexpectedly cut over with a failed member")
			}
			var unchanged []string
			if e = db.QueryRow(ctx, "SELECT owners FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2", collection, job.bucket).Scan(&unchanged); e != nil || strings.Join(unchanged, ",") != strings.Join(job.owners, ",") {
				t.Fatal("failed copy changed active owners", e)
			}
			started, release := make(chan struct{}), make(chan struct{})
			once := &sync.Once{}
			delayed := *runtime
			delayed.open = func(ctx context.Context, node string) (shardConnection, error) {
				conn, e := runtime.open(ctx, node)
				if e != nil {
					return nil, e
				}
				return &delayedShardRead{conn, started, release, once}, nil
			}
			finished := make(chan error, 1)
			go func() { finished <- delayed.copyShardBatch(ctx, job) }()
			select {
			case <-started:
			case <-time.After(5 * time.Second):
				close(release)
				t.Fatal("copy did not reach concurrent-read gate")
			}
			response := call("PUT", "/"+collection+"/records/record-000", map[string]any{"document": map[string]any{"value": 2000}}, "concurrent-copy-update")
			close(release)
			if response.Code != 200 {
				t.Fatal("write during in-flight copy", response.Body.String())
			}
			if e = <-finished; e != nil {
				t.Fatal("concurrent copy", e)
			}
		} else if e = runtime.copyShardBatch(ctx, job); e != nil {
			t.Fatal("copy", e)
		}
		response := call("GET", "/"+collection+"/records/record-000", nil, "")
		if response.Code != 200 {
			t.Fatal("read unavailable during copy", response.Body.String())
		}
	}
	for i := 0; i < 35; i++ {
		key := fmt.Sprintf("record-%03d", i)
		response := call("GET", "/"+collection+"/records/"+key, nil, "")
		if response.Code != 200 {
			t.Fatal("post-cutover read", response.Body.String())
		}
		expected := i
		if i < 12 {
			expected += 1000
		}
		if i == 0 && raced {
			expected = 2000
		}
		var record struct {
			Document struct {
				Value int `json:"value"`
			} `json:"document"`
		}
		if json.Unmarshal(response.Body.Bytes(), &record) != nil || record.Document.Value != expected {
			t.Fatal("wrong committed version after copy")
		}
	}
	if call("GET", "/"+collection+"/records/record-035", nil, "").Code != 404 {
		t.Fatal("delete resurrected after migration")
	}
	// A failed mirror write never changes the published version. Exact-version
	// mirror reads remain possible when the primary is unavailable.
	var owners []string
	var bucket int
	if err = db.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key='record-000'", collection).Scan(&bucket); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRow(ctx, "SELECT owners FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2", collection, bucket).Scan(&owners); err != nil || len(owners) != 2 {
		t.Fatal("missing mirrors", err)
	}
	faulty := *runtime
	faulty.open = func(ctx context.Context, node string) (shardConnection, error) {
		if node == owners[0] {
			return nil, fmt.Errorf("fixture outage")
		}
		return runtime.open(ctx, node)
	}
	if _, _, err = faulty.get(ctx, collection, "record-000"); err != nil {
		t.Fatal("verified mirror failover", err)
	}
	if _, _, err = faulty.commitWrite(ctx, collection, "record-000", "", "outage-write", "", []byte(`{"value":7777}`), false); err == nil {
		t.Fatal("partial mirror write was published")
	}
	record, _, err := runtime.get(ctx, collection, "record-000")
	if err != nil || !bytes.Contains(record.payload, []byte("2000")) {
		t.Fatal("failed write changed committed data", err)
	}
	if _, _, err = runtime.commitWrite(ctx, collection, "record-000", "", "outage-write", "", []byte(`{"value":7777}`), false); err != nil {
		t.Fatal("retry after mirror recovery", err)
	}
	// A corrupt primary is rejected; only a matching committed mirror is returned.
	conn, e := runtime.open(ctx, owners[0])
	if e != nil {
		t.Fatal(e)
	}
	if _, e = conn.Exec(ctx, "UPDATE pollybase_shards.records SET payload=$3 WHERE collection_id=$1 AND record_key=$2", collection, "record-000", []byte("corrupt")); e != nil {
		t.Fatal(e)
	}
	closeShard(conn)
	if record, _, e := runtime.get(ctx, collection, "record-000"); e != nil || !bytes.Contains(record.payload, []byte("7777")) {
		t.Fatal("corrupt primary was returned instead of a verified mirror", e)
	}
	// Restore this fixture copy from the intact mirror for subsequent compaction checks.
	record, _, err = runtime.get(ctx, collection, "record-000")
	if err != nil {
		t.Fatal(err)
	}
	conn, e = runtime.open(ctx, owners[0])
	if e != nil {
		t.Fatal(e)
	}
	_, e = conn.Exec(ctx, "UPDATE pollybase_shards.records SET payload=$3 WHERE collection_id=$1 AND record_key=$2 AND revision=$4", collection, "record-000", record.payload, record.revision)
	closeShard(conn)
	if e != nil {
		t.Fatal(e)
	}
	// Compact old versions under the same metadata locks, keeping the exact committed version.
	for _, node := range owners {
		conn, e := runtime.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		_, e = conn.Exec(ctx, "UPDATE pollybase_shards.records SET created_at=now()-interval '48 hours' WHERE collection_id=$1 AND record_key='record-000' AND revision<>$2", collection, record.revision)
		closeShard(conn)
		if e != nil {
			t.Fatal(e)
		}
	}
	if e = runtime.compactKey(ctx, collection, "record-000", bucket); e != nil {
		t.Fatal("version compaction", e)
	}
	if _, _, e = runtime.get(ctx, collection, "record-000"); e != nil {
		t.Fatal("compaction lost committed data", e)
	}
	if _, _, e = runtime.commitWrite(ctx, collection, "record-000", "", "stale-conditional-write", "0", []byte("{}"), false); e == nil {
		t.Fatal("stale If-Match accepted")
	}
	// Simulate passage of the documented retirement grace, then exercise cleanup.
	if _, err = db.Exec(ctx, "UPDATE pollybase_shard_buckets SET retire_after=now()-interval '1 second' WHERE collection_id=$1", collection); err != nil {
		t.Fatal(err)
	}
	for {
		job, e := svc.claimShardJob(ctx)
		if errorsIsNoRows(e) {
			break
		}
		if e != nil {
			t.Fatal(e)
		}
		if e = runtime.cleanRetiredShard(ctx, job); e != nil {
			t.Fatal("retired cleanup", e)
		}
	}
	if _, _, err = runtime.get(ctx, collection, "record-000"); err != nil {
		t.Fatal("cleanup deleted an active copy", err)
	}
	alias := id()
	var sealed []byte
	if err = db.QueryRow(ctx, "SELECT credentials FROM pollybase_database_connections WHERE id=$1", nodeIDs[0]).Scan(&sealed); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials) VALUES($1,$2,$3,'alias','postgres',$4,$5,$6)", alias, cid, owner, address, remoteNames[0], sealed); err != nil {
		t.Fatal(err)
	}
	if _, err = runtime.enroll(ctx, []string{nodeIDs[0], alias}, 1); err == nil {
		t.Fatal("same physical database accepted twice")
	}
	for _, node := range nodeIDs {
		conn, e := runtime.open(ctx, node)
		if e != nil {
			t.Fatal(e)
		}
		var value string
		e = conn.QueryRow(ctx, "SELECT value FROM application_data WHERE id=1").Scan(&value)
		closeShard(conn)
		if e != nil || value != "original" {
			t.Fatal("application table changed")
		}
	}
	// Import an ordinary existing table, expose it only after verification, then
	// query/update it through Pollybase and redistribute it to a third database.
	sourceConn, e := runtime.open(ctx, nodeIDs[0])
	if e != nil {
		t.Fatal(e)
	}
	if _, e = sourceConn.Exec(ctx, "INSERT INTO application_data SELECT n,CASE WHEN n%2=0 THEN 'even' ELSE 'odd' END FROM generate_series(2,64)n"); e != nil {
		t.Fatal(e)
	}
	closeShard(sourceConn)
	importPolicy := id()
	graph.Edges = append(graph.Edges, topologyEdge{ID: importPolicy, Source: nodeIDs[0], Target: nodeIDs[1], Type: "sharding", Name: "Imported rows"})
	encoded, _ = json.Marshal(graph)
	if _, e = db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2 WHERE cluster_id=$1", cid, string(encoded)); e != nil {
		t.Fatal(e)
	}
	importedCollection := call("POST", "", map[string]any{"policyId": importPolicy, "name": "imported-table", "nodes": nodeIDs[:2], "copies": 1, "source": map[string]any{"sourceId": nodeIDs[0], "schema": "public", "table": "application_data", "key": "id"}}, "")
	if importedCollection.Code != 201 {
		t.Fatal("existing table import setup", importedCollection.Code, importedCollection.Body.String())
	}
	var importedResult struct{ ID string }
	if json.Unmarshal(importedCollection.Body.Bytes(), &importedResult) != nil {
		t.Fatal("missing imported collection")
	}
	if response := call("GET", "/"+importedResult.ID+"/records/1", nil, ""); response.Code != 409 {
		t.Fatal("partial import became readable", response.Code)
	}
	var importJob string
	var spec shardImportSpec
	if e = db.QueryRow(ctx, "SELECT id,source_id,schema_name,table_name,key_column,source_oid FROM pollybase_shard_imports WHERE collection_id=$1", importedResult.ID).Scan(&importJob, &spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID); e != nil {
		t.Fatal(e)
	}
	importLease := id()
	if _, e = db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE id=$1", importJob, importLease); e != nil {
		t.Fatal(e)
	}
	if e = svc.executeShardImport(ctx, cid, owner, importedResult.ID, importJob, importLease, spec); e != nil {
		t.Fatal("snapshot import", e)
	}
	var importedCount int64
	var importState string
	if e = db.QueryRow(ctx, "SELECT imported,state FROM pollybase_shard_imports WHERE id=$1", importJob).Scan(&importedCount, &importState); e != nil || importedCount != 64 || importState != "succeeded" {
		t.Fatal("snapshot did not activate atomically", e, importedCount, importState)
	}
	query := call("POST", "/"+importedResult.ID+"/query", map[string]any{"where": map[string]any{"value": "even"}, "limit": 5}, "")
	if query.Code != 200 {
		t.Fatal("document query", query.Code, query.Body.String())
	}
	var page struct {
		Records []struct {
			Key      string
			Document struct{ Value string }
		}
		NextCursor string
	}
	if json.Unmarshal(query.Body.Bytes(), &page) != nil || len(page.Records) != 5 || page.NextCursor == "" {
		t.Fatal("query pagination failed", query.Body.String())
	}
	for _, record := range page.Records {
		if record.Document.Value != "even" {
			t.Fatal("query filter returned wrong data")
		}
	}
	update := call("PUT", "/"+importedResult.ID+"/records/1", map[string]any{"document": map[string]any{"id": 1, "value": "api-update"}}, "imported-api-update")
	if update.Code != 200 {
		t.Fatal("imported API write", update.Body.String())
	}
	graph = wireShardTestDatabase(t, ctx, svc, cid, importPolicy, nodeIDs[2])
	rebalance := call("PUT", "/"+importedResult.ID+"/members", map[string]any{"nodes": nodeIDs, "copies": 2, "generation": 1}, "")
	if rebalance.Code != 202 {
		t.Fatal("imported membership", rebalance.Body.String())
	}
	for attempts := 0; ; attempts++ {
		job, e := svc.claimShardJob(ctx)
		if e == pgx.ErrNoRows {
			break
		}
		if e != nil || attempts > 600 {
			t.Fatal("imported redistribution stalled", e)
		}
		if e = runtime.copyShardBatch(ctx, job); e != nil {
			t.Fatal("imported redistribution", e)
		}
	}
	row := call("GET", "/"+importedResult.ID+"/records/1", nil, "")
	if row.Code != 200 || !bytes.Contains(row.Body.Bytes(), []byte("api-update")) {
		t.Fatal("imported row lost during redistribution", row.Body.String())
	}
	sourceConn, e = runtime.open(ctx, nodeIDs[0])
	if e != nil {
		t.Fatal(e)
	}
	var sourceValue string
	e = sourceConn.QueryRow(ctx, "SELECT value FROM application_data WHERE id=1").Scan(&sourceValue)
	closeShard(sourceConn)
	if e != nil || sourceValue != "original" {
		t.Fatal("import rewrote the source table", e)
	}

	exerciseOnlineImport(t, ctx, svc, cid, owner, nodeIDs, call)
	exercisePartitionStrategies(t, ctx, svc, cid, owner, nodeIDs, call)
	// Removing topology policy configuration preserves the independent live collection.
	var topologyRaw []byte
	if e := db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&topologyRaw); e != nil {
		t.Fatal(e)
	}
	var topology topologyGraph
	if e := json.Unmarshal(topologyRaw, &topology); e != nil {
		t.Fatal(e)
	}
	topology.Edges = []topologyEdge{}
	encodedTopology, _ := json.Marshal(topology)
	removalRequest := httptest.NewRequest("PUT", "/api/clusters/"+cid+"/topology", bytes.NewReader(encodedTopology))
	removalRequest.Header.Set("Content-Type", "application/json")
	removalResponse := httptest.NewRecorder()
	svc.clusterTopology(removalResponse, removalRequest, owner)
	if removalResponse.Code != 409 {
		t.Fatal("live policy bypass allowed", removalResponse.Code, removalResponse.Body.String())
	}
	exerciseTableSharding(t, ctx, svc, cid, owner, nodeIDs, call)
	exerciseAutomation(t, ctx, svc, cid, owner, other, importPolicy)
	exercisePolicyDelete(t, ctx, svc, cid, owner, other, importPolicy, importedResult.ID)
	retainedRead := call("GET", "/"+importedResult.ID+"/records/1", nil, "")
	if retainedRead.Code != 410 {
		t.Fatal("deleted policy still routes API requests", retainedRead.Code, retainedRead.Body.String())
	}
	for _, suffix := range []string{"placement", "import"} {
		if response := call("GET", "/"+importedResult.ID+"/"+suffix, nil, ""); response.Code != 410 {
			t.Fatal("deleted policy still exposes management", suffix, response.Code)
		}
	}
	if response := call("PUT", "/"+importedResult.ID+"/members", map[string]any{"nodes": nodeIDs, "copies": 2, "generation": 2}, ""); response.Code != 410 {
		t.Fatal("deleted policy still permits rebalance", response.Code)
	}
	stored, _, readErr := runtime.get(ctx, importedResult.ID, "1")
	if readErr != nil || !bytes.Contains(stored.payload, []byte("api-update")) {
		t.Fatal("deletion erased stored data", readErr)
	}
	var retained int
	if e := db.QueryRow(ctx, "SELECT count(*) FROM pollybase_shard_collections WHERE id=$1", importedResult.ID).Scan(&retained); e != nil || retained != 1 {
		t.Fatal("retained collection missing", e)
	}
	listing := call("GET", "", nil, "")
	if listing.Code != 200 || bytes.Contains(listing.Body.Bytes(), []byte(importedResult.ID)) {
		t.Fatal("runtime status", listing.Body.String())
	}
}
func errorsIsNoRows(err error) bool { return err == pgx.ErrNoRows }

type delayedShardRead struct {
	shardConnection
	started, release chan struct{}
	once             *sync.Once
}

func (c *delayedShardRead) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if strings.HasPrefix(sql, "SELECT payload,digest,deleted") && len(args) > 1 && args[1] == "record-000" {
		c.once.Do(func() {
			close(c.started)
			select {
			case <-c.release:
			case <-ctx.Done():
			}
		})
	}
	return c.shardConnection.QueryRow(ctx, sql, args...)
}
