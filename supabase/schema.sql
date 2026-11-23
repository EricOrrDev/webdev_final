-- ==============================================================================
-- OpenStreetMap & Bend GIS Validation Database Schema (Supabase / PostgreSQL)
-- ==============================================================================

-- 1. Create Questions Table with UUID primary key and category
CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL DEFAULT 'sidewalk_surface',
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

-- Ensure category column exists if table was created previously
ALTER TABLE questions ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'sidewalk_surface';

-- 2. Create Answers Table with Foreign Key to questions
CREATE TABLE IF NOT EXISTS answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  session_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_answers_question_id ON answers(question_id);
CREATE INDEX IF NOT EXISTS idx_questions_verified ON questions(verified);
CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category);

-- 4. Multi-user Consensus Verification Trigger:
-- When 3 or more people agree on the same answer, mark the question as verified.
CREATE OR REPLACE FUNCTION check_question_verification()
RETURNS TRIGGER AS $$
DECLARE
  matching_count INT;
BEGIN
  SELECT COUNT(*) INTO matching_count
  FROM answers
  WHERE question_id = NEW.question_id AND answer = NEW.answer;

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
