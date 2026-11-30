CREATE TABLE business_suppliers (
  id uuid PRIMARY KEY,
  contact_id uuid NOT NULL UNIQUE REFERENCES business_contacts(id),
  details jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_conversations (
  id uuid PRIMARY KEY,
  contact_id uuid NOT NULL REFERENCES business_contacts(id),
  external_ref text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('new','waiting','interested','declined','closed','opt-out','bounce')),
  summary text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
