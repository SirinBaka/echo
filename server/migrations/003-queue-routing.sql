CREATE TABLE queue_routes (
  school text NOT NULL,
  queue text NOT NULL CHECK(queue IN ('feedback','connection')),
  teacher_id uuid NOT NULL REFERENCES accounts(id),
  PRIMARY KEY(school,queue)
);
