-- supabase/migrations/021_skills_columns.sql

ALTER TABLE skills
  ADD COLUMN IF NOT EXISTS file_type    text    NOT NULL DEFAULT 'md',
  ADD COLUMN IF NOT EXISTS order_index  integer NOT NULL DEFAULT 0;
