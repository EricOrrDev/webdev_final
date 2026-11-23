-- ==============================================================================
-- OpenStreetMap Validation Database Schema (Supabase / PostgreSQL)
-- ==============================================================================

-- 1. Create Questions Table
CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  question_type TEXT NOT NULL CHECK (question_type IN ('bool', 'multi', 'examples')),
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  heading DOUBLE PRECISION DEFAULT 0,
  pitch DOUBLE PRECISION DEFAULT 0,
  osm_id TEXT,
  verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create Answers Table with Foreign Key to questions
CREATE TABLE IF NOT EXISTS answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  session_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for fast query performance
CREATE INDEX IF NOT EXISTS idx_answers_question_id ON answers(question_id);
CREATE INDEX IF NOT EXISTS idx_questions_verified ON questions(verified);

-- 4. Automatic Verification Logic:
-- When a question receives at least 3 matching answers from multiple users,
-- mark the question as verified.
CREATE OR REPLACE FUNCTION check_question_verification()
RETURNS TRIGGER AS $$
DECLARE
  matching_count INT;
BEGIN
  -- Count how many answers for this question agree with the newly submitted answer
  SELECT COUNT(*) INTO matching_count
  FROM answers
  WHERE question_id = NEW.question_id AND answer = NEW.answer;

  -- Threshold: if 3 or more users agree on this answer, mark verified
  IF matching_count >= 3 THEN
    UPDATE questions
    SET verified = TRUE
    WHERE id = NEW.question_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_question_verification ON answers;
CREATE TRIGGER trg_check_question_verification
AFTER INSERT ON answers
FOR EACH ROW
EXECUTE FUNCTION check_question_verification();

-- 5. Seed sample questions with real coordinates
INSERT INTO questions (question, question_type, options, lat, lng, heading, pitch, osm_id)
VALUES
  (
    'Is this sidewalk concrete or asphalt?',
    'multi',
    '["Concrete", "Asphalt", "Brick / Pavers", "Gravel / Unpaved"]'::jsonb,
    47.6101,
    -122.3370,
    120.0,
    -5.0,
    'way/12345678'
  ),
  (
    'Is there an APS (Accessible Pedestrian Signal) at this crosswalk?',
    'bool',
    '["Yes", "No"]'::jsonb,
    47.6097,
    -122.3331,
    45.0,
    0.0,
    'node/98765432'
  ),
  (
    'Is there a detectable tactile paving / bump tile on this curb ramp?',
    'bool',
    '["Yes", "No"]'::jsonb,
    47.6080,
    -122.3355,
    210.0,
    -10.0,
    'node/55443322'
  ),
  (
    'What type of crosswalk markings are present?',
    'multi',
    '["Continental (zebra stripes)", "Standard (parallel lines)", "Ladder / Dashed", "No markings visible"]'::jsonb,
    47.6062,
    -122.3321,
    180.0,
    -2.0,
    'way/87654321'
  )
ON CONFLICT DO NOTHING;
