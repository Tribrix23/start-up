# Dashboard access and sessions

Dashboard requests validate an opaque session against PostgreSQL in the Next.js
proxy before rendering or the opening animation. Server layouts and workspace
pages repeat the authentication / ownership boundary. Missing, invalid, revoked,
or expired sessions receive a direct login redirect and an expired cookie.
Authentication service errors fail closed with 503.

The login URL preserves only a validated local dashboard path in `next`.
Password login and MFA completion validate the return destination again.
The destination still undergoes ownership checks. External URLs, protocol-relative
URLs, backslashes, controls and encoded path separators are rejected.
A signed-in visitor to another account is redirected directly to an animated
Not authorized dialog with a single OK button. No target account shell or cluster
data is rendered. OK goes to the signed-in account's own destination.
A missing cluster in the account's workspace uses the same generic dialog.

The client rechecks on dashboard navigation, focus, visibility restoration and
back/forward cache restoration. It does not poll. Successful password/MFA login
uses a full navigation to avoid reusing the previous account's client router cache.
The prior browser session is revoked when its replacement session is issued.

Session tokens remain random 32-byte opaque values; PostgreSQL stores only their
SHA-256 hashes. Tokens are never accepted from a dashboard URL or stored in client
storage. Cookies are HttpOnly, SameSite=Lax, Path=/, high priority and have a
30-day maximum age. Production cookies use Secure and the __Host- prefix with
no Domain. Plain localhost development uses the development cookie name.
Ambiguous duplicate session cookies and malformed tokens are rejected.

Both Next.js and Go enforce 30 days from creation and the stored expiration.
Inactivity does not expire a session. Activity timestamps are still updated at most
once per five minutes for account visibility. Existing sessions keep their original
stored expiration and cookie lifetime; signing in again creates a 30-day session.
Cookies cannot bypass the server-side maximum lifetime or stored expiration.
Go accepts only the production cookie when configured for HTTPS/production.
Existing per-resource ownership checks, CSRF checks, CSP and other headers remain
in force. Authenticated pages and redirects are served without shared caching.

Verification includes anonymous, malformed, duplicate, wrong-account and rightful
sessions; post-login return to a foreign account; expired and revoked
sessions; session replacement; direct cluster API ownership; CSRF rejection; and
safe redirect validation, plus continued access after inactivity. Live tests use disposable fixture accounts, not existing
users. These checks establish the specified boundaries, not immunity to every
possible attack.

The backend sources are locally ignored in this repository. Include the updated
Go authentication code and schema when deploying the frontend changes.
