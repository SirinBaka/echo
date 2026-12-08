CREATE TABLE teacher_presence (
  teacher_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('available','busy','away','offline','do_not_disturb')),
  heartbeat_at timestamptz,
  schedule jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(schedule)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE teacher_presence ENABLE ROW LEVEL SECURITY;
