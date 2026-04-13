-- supabase/migrations/017_template_authoring.sql

-- Add slide_html and locked_elements to template_sections
ALTER TABLE template_sections
  ADD COLUMN IF NOT EXISTS slide_html      TEXT,
  ADD COLUMN IF NOT EXISTS locked_elements JSONB NOT NULL DEFAULT '[]';

-- Add status and version to templates
ALTER TABLE templates
  ADD COLUMN IF NOT EXISTS status  TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
