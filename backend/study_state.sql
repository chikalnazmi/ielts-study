-- Additive migration for an existing Neon deployment.
CREATE TABLE IF NOT EXISTS study_states (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL
);
