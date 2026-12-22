package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"flag"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"time"
)

func main() {
	directory := flag.String("dir", "", "development certificate output directory")
	flag.Parse()
	if *directory == "" {
		fmt.Fprintln(os.Stderr, "Set -dir to a private development directory.")
		os.Exit(1)
	}
	names := []string{"ca.crt", "server.crt", "server.key"}
	existing := 0
	for _, name := range names {
		if _, err := os.Stat(filepath.Join(*directory, name)); err == nil {
			existing++
		}
	}
	if existing == len(names) {
		fmt.Println("Existing development TLS files retained.")
		return
	}
	if existing > 0 {
		fmt.Fprintln(os.Stderr, "Incomplete TLS files found; refusing to overwrite keys.")
		os.Exit(1)
	}
	if err := os.MkdirAll(*directory, 0700); err != nil {
		panic("could not create private TLS directory")
	}
	caKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		panic("key generation failed")
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		panic("key generation failed")
	}
	serial := func() *big.Int {
		value, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 128))
		if err != nil {
			panic("serial generation failed")
		}
		return value
	}
	now := time.Now()
	ca := &x509.Certificate{SerialNumber: serial(), Subject: pkix.Name{CommonName: "Pollybase native SQL development CA"}, NotBefore: now.Add(-time.Hour), NotAfter: now.Add(30 * 24 * time.Hour), IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign | x509.KeyUsageDigitalSignature}
	caDER, err := x509.CreateCertificate(rand.Reader, ca, ca, &caKey.PublicKey, caKey)
	if err != nil {
		panic("CA generation failed")
	}
	cert := &x509.Certificate{SerialNumber: serial(), Subject: pkix.Name{CommonName: "coordinator"}, DNSNames: []string{"coordinator", "worker-1", "worker-2", "worker-3", "localhost"}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}, NotBefore: now.Add(-time.Hour), NotAfter: ca.NotAfter, KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, err := x509.CreateCertificate(rand.Reader, cert, ca, &key.PublicKey, caKey)
	if err != nil {
		panic("certificate generation failed")
	}
	private, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		panic("key encoding failed")
	}
	files := map[string]*pem.Block{"ca.crt": {Type: "CERTIFICATE", Bytes: caDER}, "server.crt": {Type: "CERTIFICATE", Bytes: der}, "server.key": {Type: "PRIVATE KEY", Bytes: private}}
	for name, block := range files {
		file, err := os.OpenFile(filepath.Join(*directory, name), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			panic("could not create TLS file without overwriting")
		}
		_, err = file.Write(pem.EncodeToMemory(block))
		file.Close()
		if err != nil {
			panic("TLS file write failed")
		}
	}
	fmt.Println("Generated development-only TLS files; private key contents were not printed.")
}
