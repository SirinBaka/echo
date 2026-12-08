CREATE TABLE safety_flags (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES cases(id),
  message_id uuid REFERENCES messages(id),
  event_key text NOT NULL UNIQUE,
  rule_version text NOT NULL,
  category text NOT NULL,
  status text NOT NULL CHECK(status IN ('awaiting_review','under_review','reviewed','action_required','referred','resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX safety_case_status ON safety_flags(case_id,status,created_at);
CREATE TABLE safety_review_history (
  id uuid PRIMARY KEY,
  flag_id uuid NOT NULL REFERENCES safety_flags(id),
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  prior_status text NOT NULL,
  status text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral_requests (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES cases(id),
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  destination_id text NOT NULL,
  destination_label text NOT NULL,
  reason text NOT NULL CHECK(reason IN ('specialist','follow_up','coordination')),
  status text NOT NULL CHECK(status IN ('drafted','pending_approval','cancelled')),
  request_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(case_id,teacher_id,request_key)
);
CREATE TABLE referral_status_history (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES referral_requests(id),
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE safety_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE safety_review_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_status_history ENABLE ROW LEVEL SECURITY;
