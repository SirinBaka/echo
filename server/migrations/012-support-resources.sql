CREATE TABLE support_resources (
  id uuid PRIMARY KEY,
  school text NOT NULL,
  author_id uuid NOT NULL REFERENCES accounts(id),
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('calm','listening','school')),
  url text NOT NULL,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_resources_public ON support_resources(school,published_at) WHERE published_at IS NOT NULL;
ALTER TABLE support_resources ENABLE ROW LEVEL SECURITY;
