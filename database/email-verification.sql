-- Matches the schema initialized by lib/auth/email-verification.ts.
-- Run while connected to the application's PostgreSQL database.
-- The application stores a token-bound hash of each code, never its plain text.

CREATE TABLE IF NOT EXISTS pollybase_email_challenges (
    id          text PRIMARY KEY,
    email       text NOT NULL,
    first_name  text NOT NULL,
    code_hash   text NOT NULL,
    expires_at  timestamptz NOT NULL,
    attempts    integer NOT NULL DEFAULT 0,
    sent        boolean NOT NULL DEFAULT false,
    verified_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pollybase_email_send_limits (
    id             text PRIMARY KEY,
    window_started timestamptz NOT NULL,
    last_sent      timestamptz NOT NULL,
    sends          integer NOT NULL
);
