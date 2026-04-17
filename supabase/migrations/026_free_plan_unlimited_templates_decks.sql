-- Remove template and deck limits for free plan (set to -1 = unlimited)

ALTER TABLE organizations
  ALTER COLUMN plan_limits
  SET DEFAULT '{
    "plan": "free",
    "max_projects": 2,
    "max_members": 5,
    "max_templates": -1,
    "max_decks": -1,
    "max_ai_tokens": 50000
  }'::jsonb;

-- Update existing free plan orgs
UPDATE organizations
SET plan_limits = plan_limits
  || '{"max_templates": -1, "max_decks": -1}'::jsonb
WHERE plan_limits->>'plan' = 'free'
   OR plan_limits ? 'plan' = false;
