package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestPostgresConnectionErrorsAreUsefulAndRedacted(t *testing.T) {
	const secret = "fixture-password-never-display"
	for _, test := range []struct {
		name  string
		cause error
		host  string
		want  string
	}{
		{"authentication", &pgconn.PgError{Code: "28P01", Message: secret}, "db.example", "authentication failed"},
		{"database", &pgconn.PgError{Code: "3D000", Message: secret}, "db.example", "name does not exist"},
		{"capacity", &pgconn.PgError{Code: "53300", Message: secret}, "db.example", "connection limit"},
		{"server response", &pgconn.PgError{Code: "XX000", Message: secret}, "db.example", "server rejected"},
		{"certificate", &tls.CertificateVerificationError{Err: x509.UnknownAuthorityError{}}, "db.example", "TLS certificate"},
		{"dns", &net.DNSError{Err: secret, Name: secret}, "db.example", "hostname could not be resolved"},
		{"policy", errDatabaseNetworkPolicy, "db.example", "network policy"},
		{"network", &net.OpError{Op: "dial", Net: "tcp", Err: errors.New(secret)}, "db.example", "endpoint could not be reached"},
		{"supabase direct", &net.OpError{Op: "dial", Net: "tcp", Err: errors.New(secret)}, "db.fixture.supabase.co", "Session pooler"},
		{"supabase timeout", context.DeadlineExceeded, "db.fixture.supabase.co", "IPv6"},
		{"unknown", errors.New(secret), "db.example", "verified PostgreSQL connection"},
	} {
		t.Run(test.name, func(t *testing.T) {
			wrapped := fmt.Errorf("driver %s: %w", secret, test.cause)
			message := postgresConnectionError(wrapped, test.host).Error()
			if !strings.Contains(message, test.want) || strings.Contains(message, secret) {
				t.Fatalf("diagnostic was incorrect or leaked driver contents: %q", message)
			}
		})
	}
}
