-- Update free plan limits: 1 project, 1 template, 3 decks, 5 members
ALTER TABLE organizations
  ALTER COLUMN plan_limits
  SET DEFAULT '{
    "plan": "free",
    "max_projects": 1,
    "max_members": 5,
    "max_templates": 1,
    "max_decks": 3
  }'::jsonb;

-- Update existing orgs on free plan
UPDATE organizations
SET plan_limits = plan_limits
  || '{"max_templates": 1, "max_decks": 3}'::jsonb
WHERE plan_limits->>'plan' = 'free'
   OR plan_limits ? 'plan' = false;
