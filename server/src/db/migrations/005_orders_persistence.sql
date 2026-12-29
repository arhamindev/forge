CREATE TABLE orders (
  id uuid PRIMARY KEY,
  public_ref text NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  item_count integer NOT NULL CHECK (item_count > 0),
  subtotal numeric(12, 2) NOT NULL CHECK (subtotal >= 0),
  payment_method text NOT NULL CHECK (payment_method = 'pay_on_delivery'),
  status text NOT NULL DEFAULT 'recorded'
    CHECK (status IN ('recorded', 'pending', 'processing', 'shipped', 'delivered', 'cancelled')),
  delivery_snapshot jsonb NOT NULL CHECK (jsonb_typeof(delivery_snapshot) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_public_ref_format CHECK (public_ref ~ '^FRG-[A-F0-9]{8}$'),
  CONSTRAINT orders_public_ref_unique UNIQUE (public_ref)
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  line_number integer NOT NULL CHECK (line_number > 0),
  item_kind text NOT NULL CHECK (item_kind IN ('part', 'build')),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
  item_snapshot jsonb NOT NULL CHECK (jsonb_typeof(item_snapshot) = 'object'),
  CHECK (line_total = unit_price * quantity),
  CONSTRAINT order_items_order_line_unique UNIQUE (order_id, line_number)
);

CREATE INDEX orders_account_created_at_idx ON orders (account_id, created_at DESC);
CREATE INDEX order_items_order_id_line_number_idx ON order_items (order_id, line_number);
