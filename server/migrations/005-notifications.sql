CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY,
  recipient_user_id uuid NOT NULL REFERENCES accounts(id),
  recipient_role text NOT NULL CHECK (recipient_role IN ('student','teacher')),
  notification_type text NOT NULL,
  related_case_code text,
  related_appointment_id uuid REFERENCES appointments(id),
  title text NOT NULL,
  created_at timestamptz NOT NULL,
  read_at timestamptz,
  deduplication_key text UNIQUE
);

CREATE INDEX IF NOT EXISTS notifications_recipient_created
  ON notifications(recipient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_recipient_unread
  ON notifications(recipient_user_id)
  WHERE read_at IS NULL;
