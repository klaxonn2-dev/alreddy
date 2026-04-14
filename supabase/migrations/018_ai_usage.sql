-- Track AI token usage per org for billing / quota enforcement
create table ai_usage (
  id            uuid        default gen_random_uuid() primary key,
  org_id        uuid        not null references organizations(id) on delete cascade,
  user_id       uuid        references auth.users(id),
  model         text        not null default '',
  input_tokens  int         not null default 0,
  output_tokens int         not null default 0,
  created_at    timestamptz not null default now()
);

create index ai_usage_org_month on ai_usage (org_id, created_at);

alter table ai_usage enable row level security;

-- Users can insert usage records for orgs they belong to
create policy "insert_own_usage" on ai_usage
  for insert with check (
    org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- Users can read usage for orgs they belong to
create policy "read_org_usage" on ai_usage
  for select using (
    org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- Add default monthly AI token quota to plan_limits
update organizations
set plan_limits = plan_limits || jsonb_build_object(
  'max_ai_tokens',
  case plan_limits->>'plan'
    when 'pro'      then 500000
    when 'business' then 2000000
    else 50000
  end
)
where plan_limits is not null;

-- Update default for new orgs
alter table organizations
  alter column plan_limits
  set default '{
    "plan": "free",
    "max_projects": 1,
    "max_members": 5,
    "max_templates": 1,
    "max_decks": 3,
    "max_ai_tokens": 50000
  }'::jsonb;
