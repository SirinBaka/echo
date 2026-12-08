CREATE SEQUENCE appointment_code_number;
ALTER TABLE appointments ADD COLUMN code text;
UPDATE appointments SET code='APT-'||TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY')||'-'||LPAD(nextval('appointment_code_number')::text,6,'0');
ALTER TABLE appointments ALTER COLUMN code SET NOT NULL;
ALTER TABLE appointments ADD UNIQUE(code);
ALTER TABLE appointments ADD COLUMN meeting_url text;
ALTER TABLE appointments ADD COLUMN location text;
ALTER TABLE appointments DROP CONSTRAINT appointments_status_check;
ALTER TABLE appointments ADD CHECK(status IN ('pending','confirmed','canceled','rejected','in_progress','completed','no_show'));
DROP INDEX active_slot;
CREATE UNIQUE INDEX active_slot ON appointments(slot_id) WHERE status IN ('pending','confirmed','in_progress');
ALTER TABLE slots ADD COLUMN generated boolean NOT NULL DEFAULT false;
ALTER TABLE appointment_history ADD COLUMN message text;
ALTER TABLE appointment_history ADD COLUMN starts_at timestamptz;
ALTER TABLE appointment_history ADD COLUMN ends_at timestamptz;
ALTER TABLE appointment_reminders ADD COLUMN generation integer NOT NULL DEFAULT 0;

CREATE TABLE appointment_settings (
  teacher_id uuid PRIMARY KEY REFERENCES accounts(id),
  configuration jsonb NOT NULL
);
CREATE TABLE appointment_proposals (
  id uuid PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id),
  slot_id uuid NOT NULL REFERENCES slots(id),
  initiated_by text NOT NULL CHECK(initiated_by IN ('student','teacher')),
  message text NOT NULL,
  state text NOT NULL CHECK(state IN ('pending','accepted','declined','closed')),
  created_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX appointment_pending_proposal ON appointment_proposals(appointment_id) WHERE state='pending';

CREATE TABLE appointment_request_mail (
  appointment_id uuid PRIMARY KEY REFERENCES appointments(id),
  available_at timestamptz NOT NULL,
  lease_id uuid,
  attempts integer NOT NULL DEFAULT 0,
  result text NOT NULL DEFAULT 'pending',
  finished_at timestamptz
);
CREATE INDEX appointment_request_mail_ready ON appointment_request_mail(available_at) WHERE finished_at IS NULL;

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_request_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE slots ENABLE ROW LEVEL SECURITY;
