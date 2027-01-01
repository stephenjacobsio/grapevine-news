CREATE TABLE IF NOT EXISTS grapevine_users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (length(username) BETWEEN 3 AND 64),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grapevine_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES grapevine_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS grapevine_sessions_expiry ON grapevine_sessions(expires_at);

CREATE TABLE IF NOT EXISTS grapevine_bookmarks (
  user_id uuid NOT NULL REFERENCES grapevine_users(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (length(url) BETWEEN 1 AND 2048),
  article jsonb NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, url)
);
CREATE INDEX IF NOT EXISTS grapevine_bookmarks_saved ON grapevine_bookmarks(user_id, saved_at DESC);
