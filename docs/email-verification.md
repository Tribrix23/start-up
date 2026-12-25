# Brevo email verification

The signup form sends verification email through Brevo's transactional API using the branded HTML and plain-text templates. The API key is read only by server code at runtime and is never returned to the browser or logged. Signup requires first name, last name, email, and a password meeting the shared policy (at least eight characters and Good strength).

## Configuration

- `BREVO_API_KEY`: the existing Brevo API key.
- `DATABASE_URL`: the existing PostgreSQL connection string.
- `BREVO_SENDER_EMAIL`: a sender address registered and verified in Brevo. This is optional when the Brevo account has exactly one active sender; the app discovers that sender automatically. If there are multiple active senders, configure this variable explicitly.

Restart the development server after changing environment configuration. Do not commit environment files. These changes do not require exposing or printing their contents.

The first verification request creates `pollybase_email_challenges` and `pollybase_email_send_limits` in the configured database. The database role needs permission to create those tables. Codes expire after ten minutes, allow five verification attempts, and can be consumed only once. Resends are limited to one per minute and five per hour per email, with an additional shared cap of 200 sends per hour. Definitive provider/configuration rejections release their hourly reservation while retaining the short cooldown. Ambiguous network failures retain their reservation because delivery may have occurred. Rate-limit responses include the actual retry delay, which the signup and resend controls display as a countdown.

The complete, additive migration is [`database/auth.sql`](../database/auth.sql). It matches `lib/auth/schema.ts` and includes the user, profile, persistent session, onboarding goal, onboarding source, login throttling, and verification tables. The older `database/email-verification.sql` contains only the initial verification tables. Existing rows are preserved by the migration; older email-only challenges must be replaced with a fresh signup request because they have no pending password hash or last name.

## Copying the code

New emails show a selectable verification code with no code-copy link. Gmail and other email clients do not execute clipboard scripts, so users select and copy the code normally. The older `/authenticate/copy-code` page remains for previously issued links when deployed, but new emails do not use it.

The copy page does not verify an address. Users enter or paste the code in the original signup tab; completing all six digits automatically submits it once, with no Verify or Copy code button. Incorrect codes can be edited and submitted again automatically. An in-flight guard prevents duplicate concurrent requests. An HTTP-only challenge cookie binds verification to that browser. The password is hashed with Node's scrypt implementation and a fresh random salt. Only that hash is stored in the pending challenge. Correct verification creates the user and profile and issues a persistent session in one PostgreSQL transaction; the pending password hash is then cleared.

Sessions use a random 256-bit opaque token, with only its SHA-256 hash stored in PostgreSQL. The cookie is HTTP-only, SameSite=Lax, uses Path=/, and includes both Max-Age and Expires for 30 days. Production adds Secure and the __Host- prefix. Both Next.js and the Go API enforce a 30-day absolute lifetime and the stored expiration in PostgreSQL, including after browser restarts. Inactivity does not end a session. Last activity is updated at most once per five minutes. Sign-out revokes the database session and clears the cookie. Clearing cookies, private browsing, or server-side revocation ends persistence earlier. Email/password sign-in is implemented. GitHub OAuth sign-in and signup are available after server-side OAuth App configuration (see github-oauth.md). Google OAuth sign-in and signup are available after server-side client configuration (see google-sign-in.md).

Completing all six digits shows “Verifying…” for at least two seconds while the server request runs. After successful verification, the code view fades out over 420 milliseconds and the confirmation enters over 450 milliseconds. The confirmation stays on screen for two seconds from its entrance before redirecting; Continue allows an earlier transition. Reduced motion uses short fades. The goal question appears first, then the referral/source question. Each answer (or explicit skip) is stored in its own table with a foreign key to `pollybase_users`. A returning session resumes the first unanswered question, or `/onboarding/pricing` if both are answered but no plan is selected. The dashboard requires the current user's session, completed questions, and a saved plan; changing the user ID in the URL does not grant access to another account.

## Password reset

Forgot password now uses `/api/auth/password-reset/request` and `/api/auth/password-reset/confirm`, with the same Brevo delivery service and a dedicated password-reset email template. The email form morphs into the code and new-password form after the request succeeds; successful reset morphs into the confirmation view. The shared password policy requires at least eight characters and Good strength, with live matching feedback.

`pollybase_password_resets` stores a hash of the browser-bound token and code, a user foreign key, expiry, delivery status, consumption timestamp, and attempt counter. Codes expire after ten minutes and allow five attempts. A path-scoped HTTP-only SameSite=Strict cookie binds the request to the browser. Production sets Secure. Reset requests share the email cooldown and hourly limits with signup. Unknown addresses receive the same public response and a dummy challenge without sending email. Provider delivery failures also retain the generic response and quota to avoid disclosing account existence through those responses.

A successful reset atomically changes the salted scrypt password hash, consumes all pending reset codes for the account, and revokes all existing sessions. The user must sign in again. No plaintext password or code is stored in PostgreSQL.

Onboarding pricing reuses `components/pricing/pricing-page.tsx` with its comparison table and automatic scrolling disabled. Start free activates Developer. The other plan buttons open a plan-specific inquiry dialog with contact and return-to-plans actions; they do not activate paid subscriptions. Selecting Developer saves the plan and billing interval in `pollybase_user_plans`, linked to the user. Paid plans are not activated and no checkout or charges occur. The `/onboarding/launch` screen then displays the transparent logo with the word Pollybase on the saved light or dark background. The smaller logo starts centered, then slides left as the smaller wordmark appears. It uses only the smoke-reveal effect extracted from the supplied AnimatedText component (1.25 seconds), waits another 1.5 seconds after that animation ends, and opens `/dashboard/{userId}/cluster`. The word reveal waits for the logo to load. Completed-account sign-ins also pass through this launch screen, while incomplete accounts resume onboarding. Reduced motion replaces the smoke effect with a short fade.

## Checks

Run `node --conditions=react-server --test scripts/auth.test.mjs scripts/brevo-verification.test.mjs scripts/password-policy.test.mjs scripts/verification-email.test.mjs scripts/password-reset.test.mjs` for provider, password, reset, and template tests. Set `TEST_DATABASE_URL` to a local test database connection to also run PostgreSQL integration checks. Those checks create and remove isolated random schemas and mock all outgoing email requests; they do not load `.env` files or send messages.

The development-only template preview remains at `/api/dev/verification-email`.
