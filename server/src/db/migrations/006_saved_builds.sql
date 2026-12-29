CREATE TABLE saved_builds (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 60),
  selected_parts jsonb NOT NULL CHECK (jsonb_typeof(selected_parts) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX saved_builds_account_updated_at_idx
  ON saved_builds (account_id, updated_at DESC, id DESC);
