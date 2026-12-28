-- Migration 004: Add Two-Source (Book Back vs Additional Questions) & Section-wise organisation
-- Idempotent for Neon PostgreSQL production databases

ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(32) NOT NULL DEFAULT 'BOOK BACK',
    ADD COLUMN IF NOT EXISTS section_key VARCHAR(80) NOT NULL DEFAULT 'general',
    ADD COLUMN IF NOT EXISTS section_title VARCHAR(180) NOT NULL DEFAULT 'General Questions',
    ADD COLUMN IF NOT EXISTS section_order INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS pdf_filename VARCHAR(255) NOT NULL DEFAULT '';

-- Backfill source_type from source_group safely on existing rows
UPDATE questions
SET source_type = CASE
    WHEN LOWER(COALESCE(source_group, '')) LIKE '%additional%' OR in_unit_test = TRUE THEN 'ADDITIONAL QUESTIONS'
    ELSE 'BOOK BACK'
END
WHERE source_type IS NULL OR source_type = '' OR source_type NOT IN ('BOOK BACK', 'ADDITIONAL QUESTIONS');

-- Expand allowed mark categories to support 1, 2, 3, 4, 5, and 7 marks
ALTER TABLE questions DROP CONSTRAINT IF EXISTS ck_questions_marks;
ALTER TABLE questions ADD CONSTRAINT ck_questions_marks CHECK (marks IN (1, 2, 3, 4, 5, 7));

ALTER TABLE questions DROP CONSTRAINT IF EXISTS ck_questions_source_type;
ALTER TABLE questions ADD CONSTRAINT ck_questions_source_type CHECK (source_type IN ('BOOK BACK', 'ADDITIONAL QUESTIONS'));

CREATE INDEX IF NOT EXISTS idx_questions_chapter_section_source
    ON questions(chapter_id, section_key, source_type, section_order);
