-- Increase free plan project limit from 1 to 2
ALTER TABLE organizations
  ALTER COLUMN plan_limits
  SET DEFAULT '{
    "plan": "free",
    "max_projects": 2,
    "max_members": 5,
    "max_templates": 1,
    "max_decks": 3
  }'::jsonb;

-- Update existing free plan orgs
UPDATE organizations
SET plan_limits = plan_limits || '{"max_projects": 2}'::jsonb
WHERE (plan_limits->>'plan' = 'free' OR plan_limits ? 'plan' = false)
  AND (plan_limits->>'max_projects')::int < 2;
