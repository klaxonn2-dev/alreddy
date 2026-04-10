-- Auto-create presentation_users row for every new auth signup.
-- Without this, email/password sign-ups fail because there is no
-- presentation_users row, which every table (organizations, org_members, …)
-- requires via FK.  Google OAuth users were already covered by a manual
-- trigger created in the Supabase dashboard; this migration makes it
-- explicit and idempotent.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.presentation_users (id, email, name, avatar_url, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    ),
    NEW.raw_user_meta_data->>'avatar_url',
    'viewer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Backfill: create rows for any existing auth users without a profile row
INSERT INTO public.presentation_users (id, email, name, avatar_url, role)
SELECT
  au.id,
  au.email,
  COALESCE(
    au.raw_user_meta_data->>'full_name',
    au.raw_user_meta_data->>'name',
    split_part(au.email, '@', 1)
  ),
  au.raw_user_meta_data->>'avatar_url',
  'viewer'
FROM auth.users au
LEFT JOIN public.presentation_users pu ON pu.id = au.id
WHERE pu.id IS NULL;
