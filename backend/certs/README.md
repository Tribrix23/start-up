Supabase database CA

`supabase-root-2021.pem` is a public CA certificate, not a private key.
Downloaded from the certificate URL configured by Supabase's official dashboard:
https://github.com/supabase/supabase/blob/master/apps/studio/hooks/custom-content/custom-content.json

Source: https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
SHA-256 certificate fingerprint: 80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA
Expires: 2031-04-26 10:56:53 UTC.

Embedded in the Go executable and added to system trust only for Supabase database hostnames.
Hostname verification and TLS 1.2+ remain mandatory. Other providers retain system trust.
No certificate is downloaded or trusted from a database connection at runtime.
Before expiry or provider rotation, obtain the replacement from Supabase's official source,
verify its CA properties and provenance, update the fingerprint test, and rebuild the backend.
