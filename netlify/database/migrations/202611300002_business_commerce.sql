CREATE TABLE business_variants (
  sku text PRIMARY KEY REFERENCES commerce_inventory(sku),
  product_slug text NOT NULL REFERENCES business_products(slug),
  label text NOT NULL,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents BETWEEN 1 AND 10000000),
  position integer NOT NULL,
  UNIQUE (product_slug, position)
);
