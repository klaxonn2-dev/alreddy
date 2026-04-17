-- 025_generation_metadata.sql
-- Add generation tracking columns to the slides table.
-- generated_at: set once when the AI generates the slide (trigger on INSERT).
-- last_edited_at: updated on every data change (trigger on UPDATE when data JSONB changes).
-- These power the quality signal dashboard: high edit-rate sections = low AI quality.

ALTER TABLE slides
  ADD COLUMN IF NOT EXISTS generated_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_edited_at TIMESTAMPTZ;

-- Backfill generated_at for existing rows using created_at as proxy.
UPDATE slides SET generated_at = created_at WHERE generated_at IS NULL;

-- Trigger: set generated_at on INSERT (first time only).
CREATE OR REPLACE FUNCTION slides_set_generated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.generated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_slides_generated_at ON slides;
CREATE TRIGGER trg_slides_generated_at
  BEFORE INSERT ON slides
  FOR EACH ROW
  WHEN (NEW.generated_at IS NULL)
  EXECUTE FUNCTION slides_set_generated_at();

-- Trigger: update last_edited_at when data JSONB changes after initial generation.
CREATE OR REPLACE FUNCTION slides_set_last_edited_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  -- Only track edits that happen after generation (not the generation insert itself).
  IF OLD.generated_at IS NOT NULL AND NEW.data IS DISTINCT FROM OLD.data THEN
    NEW.last_edited_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_slides_last_edited_at ON slides;
CREATE TRIGGER trg_slides_last_edited_at
  BEFORE UPDATE ON slides
  FOR EACH ROW
  EXECUTE FUNCTION slides_set_last_edited_at();

-- Index for dashboard query: find slides with high edit rates.
CREATE INDEX IF NOT EXISTS idx_slides_last_edited ON slides(last_edited_at)
  WHERE last_edited_at IS NOT NULL;
