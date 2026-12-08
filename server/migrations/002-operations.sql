CREATE TABLE schools (
  id text PRIMARY KEY,
  duty_teacher uuid REFERENCES accounts(id)
);
INSERT INTO schools(id) SELECT school FROM accounts UNION SELECT school FROM cases ON CONFLICT DO NOTHING;
ALTER TABLE accounts DROP CONSTRAINT accounts_role_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK(role IN ('student','teacher','admin','editor'));
ALTER TABLE cases ADD COLUMN queue text NOT NULL DEFAULT 'consultation';
ALTER TABLE cases ADD COLUMN form_version integer NOT NULL DEFAULT 1;
ALTER TABLE mail_outbox ADD COLUMN reminder_hour integer;
UPDATE mail_outbox SET reminder_hour=24 WHERE kind='overdue';
CREATE UNIQUE INDEX mail_cycle_hour ON mail_outbox(cycle,reminder_hour) WHERE kind='overdue';
CREATE TABLE staff_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  school text NOT NULL, actor_id uuid NOT NULL REFERENCES accounts(id), event text NOT NULL,
  target text NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE guest_items (
  owner_id uuid NOT NULL REFERENCES accounts(id),
  kind text NOT NULL CHECK(kind IN ('mood','journal','plant','garden','postcard')),
  item_key text NOT NULL, value jsonb NOT NULL, updated_at timestamptz NOT NULL,
  PRIMARY KEY(owner_id,kind,item_key)
);
CREATE TABLE slots (
  id uuid PRIMARY KEY, school text NOT NULL, teacher_id uuid NOT NULL REFERENCES accounts(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, enabled boolean NOT NULL DEFAULT true,
  CHECK(ends_at>starts_at), UNIQUE(teacher_id,starts_at)
);
CREATE TABLE appointments (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES accounts(id),
  slot_id uuid NOT NULL REFERENCES slots(id), status text NOT NULL CHECK(status IN ('pending','confirmed','canceled')),
  type text NOT NULL, note text NOT NULL, request_key uuid NOT NULL, created_at timestamptz NOT NULL,
  hold_until timestamptz NOT NULL, UNIQUE(owner_id,request_key)
);
CREATE UNIQUE INDEX active_slot ON appointments(slot_id) WHERE status IN ('pending','confirmed');
CREATE TABLE appointment_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id), actor_id uuid REFERENCES accounts(id),
  status text NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE content_revisions (
  id uuid PRIMARY KEY, school text NOT NULL, kind text NOT NULL, slug text NOT NULL,
  version integer NOT NULL, content jsonb NOT NULL, actor_id uuid NOT NULL REFERENCES accounts(id),
  published_at timestamptz, created_at timestamptz NOT NULL,
  UNIQUE(school,kind,slug,version)
);
CREATE TABLE moderation_items (
  case_id uuid PRIMARY KEY REFERENCES cases(id),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected')),
  public_text text, submission_text text, updated_at timestamptz NOT NULL
);
CREATE TABLE inbox_links (
  code_hash text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES accounts(id),
  expires_at timestamptz NOT NULL, consumed_at timestamptz
);
CREATE TABLE mini_sessions (
  token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts(id),
  inbox_owner uuid NOT NULL REFERENCES accounts(id), expires_at timestamptz NOT NULL
);
