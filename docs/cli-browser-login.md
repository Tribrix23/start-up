# CLI browser sign-in

The standalone CLI defaults to browser approval:

```powershell
.\pollybase.exe connect https://your-pollybase.example --workspace my-workspace
```

The command opens the website and displays a matching approval code. Users sign in through the existing GitHub or email flow, including configured MFA, and explicitly approve the code. GitHub-only accounts need no account password. The terminal still requests a separate cluster password; when creating a cluster it asks the user to choose and confirm that new password. `--password-login` retains the existing email/password terminal flow.

Approval requests expire in five minutes and can be redeemed once. The backend stores hashes of both the device secret and approval code, rate-limits starts and approvals, enforces polling intervals, and checks session authentication and same-origin writes. Browser approval cannot be performed with an access token. Destructive-action MFA policy applies to approval. Login return destinations allow only dashboard paths and the exact CLI approval route with a valid code, including across GitHub redirects.

On redemption the CLI receives a ten-minute access token scoped to reading cluster information, creating clusters, and connecting with a cluster password. It holds the token only in process memory and requests revocation when the command exits normally. Expiry limits its lifetime if the process is interrupted. Account settings, data access and cluster-setting mutations are outside those scopes.

Rebuild downloadable executables using `npm run cli:build`. The private PowerShell deployment script also rebuilds them before constructing its images. Deploy the backend migration and API routes, the frontend approval page, and updated download assets together. The existing download relay serves the backend's assets in the split Vercel/API deployment. Private backend sources and generated downloads remain excluded from Git; the existing private deployment workflow must ship them.

Verification: `node scripts/cli-browser-http.cjs`, `node scripts/dashboard-access.test.mjs`, and `go test ./cmd/pollybase` (from backend). Integration fixtures are restricted to a local database and are removed afterwards.
