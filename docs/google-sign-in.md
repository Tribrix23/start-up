# Google sign-in

The sign-in and signup pages offer GitHub, Google, and email/password. Google uses server-side Authorization Code + S256 PKCE and OpenID Connect. It does not require Microsoft Entra, SAML certificates, an enterprise directory, or a ChatGPT account.

## Google Cloud setup

In [Google Cloud Console](https://console.cloud.google.com/), select or create the project for Pollybase. Open **Google Auth Platform** and configure the app branding, support email, and audience. Choose **External** to allow people outside your organization. While the app is in Testing, add your Google account under test users; publish the consent configuration when ready for public access.

Create an OAuth client with application type **Web application**. Set the authorized redirect URI to exactly:

```text
https://pollybase.vercel.app/api/auth/google/callback
```

For local development, register a separate URI/client using `http://localhost:3000/api/auth/google/callback`. Keep production and preview redirect URIs explicit. Do not use an EC2 address for the callback: the browser returns to Pollybase's public origin.

Set `PUBLIC_ORIGIN=http://localhost:3000` in the ignored `.env.development.local` file and restart `npm run dev` after changing it. This development-only value takes precedence over `.env.local` when the launcher loads its environment. Keep the production value set to `https://pollybase.vercel.app`. Opening localhost while configuring the Vercel origin causes same-origin write checks to reject sign-in with HTTP 403. Do not disable those checks to work around a configuration mismatch.

Configure these **server-only** variables on the service handling authentication:

```dotenv
PUBLIC_ORIGIN=https://pollybase.vercel.app
GOOGLE_CLIENT_ID=YOUR-WEB-CLIENT-ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=YOUR-CLIENT-SECRET
```

Never use `NEXT_PUBLIC_` variables for the secret. The client secret is not an API key or a SAML certificate. No Drive, Gmail, Calendar, or offline-access scopes are requested; the app requests only `openid profile email` and does not store Google access/refresh tokens.

In the current deployment Vercel proxies `/api` requests to Tokyo's Next.js auth service (`POLLYBASE_ROLE=api`). Put the Google credentials in that private web service's environment, with `PUBLIC_ORIGIN` set to the Vercel URL. Preserve existing database, encryption, bridge, and email configuration. The browser-facing proxy forwards the callback and `Set-Cookie`; the protected `/api/ssr/google` endpoint loads MFA page data for Vercel rendering. Deploy matching frontend and auth-service code before testing.

Use Google's [OpenID Connect guide](https://developers.google.com/identity/openid-connect/openid-connect) and [branding requirements](https://developers.google.com/identity/branding-guidelines) for current console details.

## Account behavior

- **New users:** choose Sign up → Google. A verified Google identity creates that user's own account and continues through the normal onboarding flow.
- **Returning users:** the immutable Google `sub` and OAuth client ID resolve the account, even if its email changes.
- **Existing email/GitHub accounts:** sign in with the original method, then use **Account → Security → Google sign-in → Connect**. Password confirmation and enrolled MFA are required. Matching email alone never merges accounts.
- **MFA:** enrolled Pollybase factors remain mandatory after Google authentication.
- **Disconnect:** confirm password/MFA in Account → Security. Pending linking flows are invalidated so an old callback cannot reconnect the account. Existing application sessions are not automatically revoked.
- Google-only accounts start with an unguessable password. Use Forgot password to set an email/password fallback before disconnecting Google.

The implementation verifies RS256 signatures with `jose` against Google's pinned JWKS URL, issuer, audience, authorized party, expiration, issued-at time, nonce, and verified email. One-time state and browser bindings live in PostgreSQL with ten-minute expiry, safe return destinations, and a shared sign-in admission limit. Provider error details and tokens are not logged or returned to users.

## Verification

```sh
node scripts/test-google.mjs
```

This starts and stops a disposable local PostgreSQL instance and runs Google, existing GitHub, and security-header tests. Set `POSTGRES_BIN` if PostgreSQL is installed elsewhere. Fixtures generate their own signing keys; no real Google account, provider API, or production database is contacted.

Live Google login remains unverified until the OAuth client is registered, credentials configured, and matching frontend/Tokyo releases deployed. Before enabling public access, verify new signup, returning login, existing-account linking, MFA, cancellation, expired callbacks, and disconnect using the real Google client.
