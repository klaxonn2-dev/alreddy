-- supabase/migrations/014_user_theme.sql
ALTER TABLE presentation_users
ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'auto'
  CHECK (theme IN ('auto', 'dark', 'light'));
