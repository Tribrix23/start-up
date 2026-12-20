package main

import (
	"context"
	"testing"
)

func TestCapacityPermissionFailureDoesNotFailConnection(t *testing.T) {
	address, ca := startPostgresTLSFixture(t, true)
	t.Setenv("DATABASE_CA_FILE", ca)
	t.Setenv("DATABASE_ALLOWED_CIDRS", "127.0.0.0/8")
	target, err := parseDatabaseInput(databaseInput{Name: "fixture", Adapter: "postgres", Mode: "uri", TLS: true, URI: "postgresql://tester:fixture-secret@" + address + "/fixture?sslmode=require"})
	if err != nil {
		t.Fatal(err)
	}
	version, _, size, err := probeDatabase(context.Background(), target)
	if err != nil || version == "" || size != nil {
		t.Fatal("optional storage permission failure invalidated a verified connection", err)
	}
}
