package main

import (
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/binary"
	"encoding/hex"
	"encoding/pem"
	"io"
	"os"
	"testing"
	"time"
)

// Optional credential-free PostgreSQL STARTTLS check against a hosted pooler.
func TestSupabaseLiveTLS(t *testing.T) {
	host := os.Getenv("TEST_SUPABASE_TLS_HOST")
	if host == "" {
		t.Skip("TEST_SUPABASE_TLS_HOST not set")
	}
	if !isSupabaseDatabaseHost(host) {
		t.Fatal("expected a Supabase database host")
	}
	t.Setenv("DATABASE_CA_FILE", "")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	connection, err := (safeDatabaseDialer{}).DialContext(ctx, "tcp", host+":5432")
	if err != nil {
		t.Fatal("pooler could not be reached")
	}
	defer connection.Close()
	_ = connection.SetDeadline(time.Now().Add(10 * time.Second))
	request := make([]byte, 8)
	binary.BigEndian.PutUint32(request, 8)
	binary.BigEndian.PutUint32(request[4:], 80877103)
	if _, err := connection.Write(request); err != nil {
		t.Fatal("could not request TLS")
	}
	response := make([]byte, 1)
	if _, err := io.ReadFull(connection, response); err != nil || response[0] != 'S' {
		t.Fatal("pooler did not accept TLS")
	}
	config, err := databaseTLSConfig(host)
	if err != nil {
		t.Fatal(err)
	}
	secure := tls.Client(connection, config)
	if err := secure.HandshakeContext(ctx); err != nil {
		t.Fatal("pooler certificate verification failed", err)
	}
	if len(secure.ConnectionState().VerifiedChains) == 0 {
		t.Fatal("pooler certificate chain was not verified")
	}
}

func TestSupabaseTLSRequiresNoUserCertificateConfiguration(t *testing.T) {
	t.Setenv("DATABASE_CA_FILE", "")
	block, _ := pem.Decode(supabaseRootCA)
	if block == nil {
		t.Fatal("missing bundled Supabase CA")
	}
	cert, err := x509.ParseCertificate(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	fingerprint := sha256.Sum256(cert.Raw)
	if hex.EncodeToString(fingerprint[:]) != "807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa" || !cert.IsCA || cert.CheckSignatureFrom(cert) != nil || time.Until(cert.NotAfter) < 90*24*time.Hour {
		t.Fatal("bundled provider CA changed, is invalid, or needs renewal")
	}
	for _, host := range []string{"db.example.supabase.co", "aws-0-eu-west-1.pooler.supabase.com"} {
		config, err := databaseTLSConfig(host)
		if err != nil || config.RootCAs == nil {
			t.Fatalf("missing automatic provider trust for %s", host)
		}
		if config.InsecureSkipVerify || config.MinVersion < tls.VersionTLS12 || config.ServerName != host {
			t.Fatal("automatic provider trust weakened TLS verification")
		}
		if _, err := cert.Verify(x509.VerifyOptions{Roots: config.RootCAs, KeyUsages: []x509.ExtKeyUsage{x509.ExtKeyUsageAny}}); err != nil {
			t.Fatal("provider root is not trusted", err)
		}
	}
	for _, host := range []string{"db.example.com", "db.example.supabase.co.evil.com", "pooler.supabase.com.evil.com", "evilpooler.supabase.com", ""} {
		config, err := databaseTLSConfig(host)
		if err != nil || config.RootCAs != nil || isSupabaseDatabaseHost(host) {
			t.Fatalf("provider trust escaped its hostname scope: %s", host)
		}
	}
}
