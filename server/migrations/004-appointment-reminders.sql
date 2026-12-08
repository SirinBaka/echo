ALTER TABLE appointments ADD COLUMN end_reason text CHECK (end_reason IN ('expired','canceled'));

CREATE TABLE appointment_reminders (
  appointment_id uuid PRIMARY KEY REFERENCES appointments(id),
  available_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  lease_id uuid,
  result text NOT NULL DEFAULT 'pending' CHECK (result IN ('pending','sending','sent','closed','retry')),
  finished_at timestamptz
);
CREATE INDEX appointment_reminders_due ON appointment_reminders(available_at) WHERE finished_at IS NULL;
CREATE INDEX slots_school_starts_at ON slots(school, starts_at);

INSERT INTO appointment_reminders (appointment_id,available_at)
SELECT a.id,GREATEST(NOW(),s.starts_at-INTERVAL '24 hours')
FROM appointments a JOIN slots s ON s.id=a.slot_id
WHERE a.status='confirmed' AND s.starts_at>NOW();
