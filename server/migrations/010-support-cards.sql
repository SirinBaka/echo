ALTER TABLE messages ADD COLUMN support_card text
  CHECK (support_card IN ('breathing','grounding','stress','reflection','resources','appointment','assessment_before','assessment_after'));
CREATE UNIQUE INDEX messages_one_assessment_per_phase ON messages(case_id,support_card)
  WHERE support_card IN ('assessment_before','assessment_after');

CREATE TABLE support_card_responses (
  message_id uuid PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id),
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers)='object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE support_card_responses ENABLE ROW LEVEL SECURITY;
