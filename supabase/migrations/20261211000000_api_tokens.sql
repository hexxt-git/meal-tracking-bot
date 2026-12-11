-- Read-only API access to a user's own log (widgets, scripts). Only the SHA-256 of the key is stored; the key itself is
-- shown once in the chat.
alter table app.users add column api_token_hash text unique;
alter table app.users add column api_token_created_at timestamptz;
