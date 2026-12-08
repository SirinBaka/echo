CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES accounts(id),
  endpoint text UNIQUE NOT NULL,
  p256dh text NOT NULL,
  auth_secret text NOT NULL,
  device_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  last_success_at timestamptz,
  revoked_at timestamptz,
  is_active boolean NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_active
  ON push_subscriptions(user_id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES accounts(id),
  tab_badge boolean NOT NULL DEFAULT true,
  favicon_badge boolean NOT NULL DEFAULT true,
  in_app_toast boolean NOT NULL DEFAULT true,
  web_push boolean NOT NULL DEFAULT true,
  sound boolean NOT NULL DEFAULT false,
  quiet_start text,
  quiet_end text,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_pins (
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  case_id uuid NOT NULL REFERENCES cases(id),
  pinned_at timestamptz NOT NULL,
  PRIMARY KEY (teacher_id, case_id)
);

CREATE TABLE IF NOT EXISTS reply_templates (
  id uuid PRIMARY KEY,
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS reply_templates_teacher
  ON reply_templates(teacher_id, updated_at DESC);
