CREATE TABLE student_journeys (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL UNIQUE REFERENCES accounts(id),
  echo_code text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE cases ADD COLUMN support_channel text NOT NULL DEFAULT 'web' CHECK(support_channel IN ('web','miniapp'));
CREATE TABLE journey_case_links (
  case_id uuid PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  journey_id uuid NOT NULL REFERENCES student_journeys(id),
  consent_source text NOT NULL CHECK (consent_source IN ('future_cases','explicit_case')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX journey_case_links_journey ON journey_case_links(journey_id);

CREATE TABLE support_queue_controls (
  case_id uuid PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('under_review','in_progress','completed','cancelled')),
  priority smallint CHECK (priority BETWEEN 0 AND 3),
  follow_up_at timestamptz,
  follow_up_sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_queue_due ON support_queue_controls(follow_up_at) WHERE follow_up_sent_at IS NULL;
CREATE TABLE urgent_support_requests (
  case_id uuid PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('submitted','awaiting_review','acknowledged','in_progress','closed','cancelled')),
  acknowledged_at timestamptz,
  closed_at timestamptz,
  next_reminder_at timestamptz,
  reminder_count integer NOT NULL DEFAULT 0 CHECK (reminder_count BETWEEN 0 AND 3),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX urgent_support_due ON urgent_support_requests(next_reminder_at) WHERE next_reminder_at IS NOT NULL;
ALTER TABLE mail_outbox DROP CONSTRAINT mail_outbox_kind_check;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_check CHECK (kind IN ('new','student','reply','overdue','urgent','urgent_reminder'));
ALTER TABLE notifications ADD COLUMN push_delivery_state text CHECK (push_delivery_state IN ('pending','sending','sent','finished'));
ALTER TABLE notifications ADD COLUMN push_attempted_at timestamptz;
CREATE INDEX support_notification_push ON notifications(created_at) WHERE push_delivery_state='pending';

ALTER TABLE student_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_case_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_queue_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE urgent_support_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE support_reminder_preferences (
  owner_id uuid PRIMARY KEY REFERENCES accounts(id),
  enabled boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE support_reminder_preferences ENABLE ROW LEVEL SECURITY;
