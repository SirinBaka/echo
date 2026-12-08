-- Authentication and ownership checks live in Fastify. Do not grant browser,
-- anonymous or reporting roles access to these tables through SQL.
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE mail_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE mail_reply_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE inbox_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE notifications ADD COLUMN related_resource_type text;
ALTER TABLE notifications ADD COLUMN related_resource_id text;
ALTER TABLE notifications ADD CONSTRAINT notification_resource_pair CHECK (
  (related_resource_type IS NULL AND related_resource_id IS NULL) OR
  (related_resource_type IS NOT NULL AND related_resource_id IS NOT NULL)
);
