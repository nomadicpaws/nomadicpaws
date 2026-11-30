CREATE TABLE business_contacts (
  id uuid PRIMARY KEY,
  domain text NOT NULL UNIQUE,
  company text NOT NULL,
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_drafts (
  id uuid PRIMARY KEY,
  contact_id uuid NOT NULL REFERENCES business_contacts(id),
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_products (
  slug text PRIMARY KEY,
  details jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  approved_at timestamptz,
  publish_at timestamptz,
  archived_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((approved_at IS NULL) = (publish_at IS NULL))
);

CREATE TABLE business_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_rate_limits (
  actor text NOT NULL,
  minute_bucket timestamptz NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (actor, minute_bucket)
);
