ALTER TABLE cases
  ADD COLUMN IF NOT EXISTS post_mood text,
  ADD COLUMN IF NOT EXISTS post_mood_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS post_mood_at timestamptz;
