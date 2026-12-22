CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  sort_order integer NOT NULL UNIQUE CHECK (sort_order > 0)
);

CREATE TABLE IF NOT EXISTS parts (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  mark text NOT NULL,
  name text NOT NULL,
  manufacturer text NOT NULL,
  model_number text,
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  currency text NOT NULL CHECK (length(currency) = 3),
  specs jsonb NOT NULL CHECK (jsonb_typeof(specs) = 'object'),
  verification jsonb NOT NULL CHECK (jsonb_typeof(verification) = 'object'),
  compatibility_coverage jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(compatibility_coverage) = 'object'),
  price_estimate_only boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL CHECK (sort_order > 0),
  CHECK (model_number IS NULL OR length(btrim(model_number)) > 0)
);

CREATE TABLE IF NOT EXISTS catalog_metadata (
  id smallint PRIMARY KEY CHECK (id = 1),
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object'),
  snapshot_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS parts_category_order_idx ON parts (category_id, sort_order);
CREATE INDEX IF NOT EXISTS parts_manufacturer_idx ON parts (manufacturer);
CREATE INDEX IF NOT EXISTS parts_specs_gin_idx ON parts USING gin (specs jsonb_path_ops);
