ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS product_category text;

UPDATE categories
SET product_category = CASE id
  WHEN 'processors' THEN 'Processor'
  WHEN 'graphics-cards' THEN 'Graphics card'
  WHEN 'motherboards' THEN 'Motherboard'
  WHEN 'memory' THEN 'Memory'
  WHEN 'storage' THEN 'Storage'
  WHEN 'power-supplies' THEN 'Power supply'
  WHEN 'cases' THEN 'Computer case'
  WHEN 'cpu-coolers' THEN 'CPU Cooler'
  ELSE name
END
WHERE product_category IS NULL;

ALTER TABLE categories
  ALTER COLUMN product_category SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS categories_product_category_idx
  ON categories (product_category);
