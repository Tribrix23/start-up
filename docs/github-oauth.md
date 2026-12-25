# GitHub sign-in

Both GitHub buttons use a server-side authorization-code flow. Google has its own
[sign-in integration](google-sign-in.md); email/password remains available. GitHub sign-in needs a GitHub OAuth
App registered by the project owner; no app credentials are committed.

## Local setup

1. In GitHub Settings → Developer settings → OAuth Apps, register an OAuth app.
2. Homepage URL: `http://localhost:3000`.
3. Authorization callback URL: `http://localhost:3000/api/auth/github/callback`.
4. Add the following to `.env.local` (never use NEXT_PUBLIC_ for these values):

```dotenv
GITHUB_CLIENT_ID=your_oauth_app_client_id
GITHUB_CLIENT_SECRET=your_oauth_app_client_secret
GITHUB_REDIRECT_URI=http://localhost:3000/api/auth/github/callback
```

5. Restart `npm run dev` after setting these values. Use the same localhost hostname
   for the app and callback so the browser-bound OAuth cookie is available.

Use a separate OAuth app for production with an HTTPS callback on the deployed
origin. Set GITHUB_REDIRECT_URI explicitly or use PUBLIC_ORIGIN. Production rejects
HTTP callbacks and callback URLs with credentials, query strings or fragments.

## Behavior

- Signup creates a Pollybase user only after GitHub returns a verified email.
  New users proceed through the existing onboarding and plan selection.
- Sign-in resolves GitHub's immutable numeric user ID to a stored identity.
- Matching emails never silently merge or link existing accounts. Existing users
  sign in with their password, then use Account → Security → Connect GitHub.
  The connection dialog handles password and enrolled MFA verification in place,
  including authenticator, email, recovery codes and passkeys. Linking requires
  the current password, recent enrolled MFA verification, the same
  active session at callback and an unclaimed GitHub identity.
- Existing MFA remains required after GitHub sign-in. No Pollybase session is issued
  until it succeeds. Return-to-dashboard paths retain the existing validation and
  ownership checks.
- Signup creates an unguessable random password hash for schema compatibility.
  Users can set a usable password through the existing email password-reset flow.
- Unconfigured apps show a useful inline error. Canceled, expired and unsuccessful
  authorizations return a mapped error without reflecting provider error text.

## Security and data

The app requests only `user:email`, not repository permissions. GitHub profile and
email endpoints are called on fixed GitHub hosts. Access and refresh tokens are
never persisted or sent to the browser. Each authorization uses an expiring,
browser-bound, hashed state record and S256 PKCE. State is consumed atomically once,
including on canceled authorizations. The verifier is stored server-side and is valid for ten minutes. Expired
transactions are cleaned up when a new authorization starts. OAuth cookies are HttpOnly, SameSite=Lax and Secure in production.
Callback redirects use the configured origin and validated dashboard destinations.
Session expiration, rotation, CSRF checks and per-resource authorization remain in
force. The OAuth identity and transaction tables are included in both schema sources.

## Verification

`node --conditions=react-server scripts/github-auth.test.mjs` exercises profile
validation and configuration validation. Set TEST_DATABASE_URL for disposable-schema
integration tests of state binding, expiry, concurrent callback reuse, PKCE/token
exchange, new-user creation, returning identities, email conflicts and explicit
account linking. GitHub responses are mocked; tests never send mock secrets to GitHub.
Real consent and callback testing requires the registered app credentials.

References:
- https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- https://docs.github.com/en/rest/users/emails

`node --conditions=react-server scripts/github-link-mfa-http.mjs` with TEST_APP_URL
and TEST_DATABASE_URL verifies the password-to-MFA-to-GitHub transition using
disposable accounts, plus single-use recovery, session-bound email verification
and passkey challenge ownership. No real emails or GitHub authorizations are sent.

## Disconnecting

Both account tabs offer Disconnect for a linked GitHub identity. The dialog uses
current-password confirmation and enrolled MFA, then removes only the signed-in
user's GitHub identity. The current Pollybase session remains signed in. Pending
link transactions are canceled, and a version check rejects a callback already
in flight before the disconnect. The card refreshes from the server afterward.
This removes the Pollybase sign-in link; GitHub's own app-authorization settings
are managed separately on GitHub.
