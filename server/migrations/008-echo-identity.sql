CREATE TABLE recovery_credentials (
  account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  issued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE case_privacy (
  case_id uuid PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
  disclosure jsonb NOT NULL CHECK (jsonb_typeof(disclosure) = 'object'),
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  notice_version text NOT NULL
);

CREATE TABLE identity_disclosure_history (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  previous_level smallint CHECK (previous_level BETWEEN 1 AND 3),
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
  field_names text[] NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  notice_version text NOT NULL
);
CREATE INDEX disclosure_history_case ON identity_disclosure_history(case_id, confirmed_at);

-- Only the trusted application database owner accesses these tables.
-- RLS denies all rows to other roles even if granted table privileges.
ALTER TABLE recovery_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_privacy ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_disclosure_history ENABLE ROW LEVEL SECURITY;
