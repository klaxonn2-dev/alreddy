-- Seed: Product Demo Q2 2026
-- Inserts the demo deck and all 11 slides extracted from the static HTML build.
-- Uses a fixed UUID so the seed is idempotent (re-run safely with ON CONFLICT).

-- ============================================================
-- 1. DECK
-- ============================================================
INSERT INTO decks (id, slug, title, date, accent, status)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'product-demo-q2-2026',
  'Product Demo Q2 2026',
  '2026-04-06',
  'violet',
  'live'
)
ON CONFLICT (id) DO UPDATE SET
  title  = EXCLUDED.title,
  date   = EXCLUDED.date,
  accent = EXCLUDED.accent,
  status = EXCLUDED.status;

-- ============================================================
-- 2. SLIDES  (delete-then-insert for clean re-seed)
-- ============================================================
DELETE FROM slides WHERE deck_id = '11111111-1111-1111-1111-111111111111';

INSERT INTO slides (deck_id, position, slide_type, data) VALUES

-- Slide 1: Title
('11111111-1111-1111-1111-111111111111', 1, 'title', '{
  "heading": "Product demo",
  "subtitle": "April 2026"
}'::jsonb),

-- Slide 2: Section divider (dark) — Revenue Growth stream
('11111111-1111-1111-1111-111111111111', 2, 'section-divider-dark', '{
  "heading": "Revenue Growth",
  "subheading": "Stream"
}'::jsonb),

-- Slide 3: Section divider (color) — Monetization team
('11111111-1111-1111-1111-111111111111', 3, 'section-divider-color', '{
  "heading": "Monetization",
  "accent": "lime"
}'::jsonb),

-- Slide 4: Section divider (color) — Value team
('11111111-1111-1111-1111-111111111111', 4, 'section-divider-color', '{
  "heading": "Value",
  "accent": "lime"
}'::jsonb),

-- Slide 5: Section divider (dark) — Engagement stream
('11111111-1111-1111-1111-111111111111', 5, 'section-divider-dark', '{
  "heading": "Engagement",
  "subheading": "Stream"
}'::jsonb),

-- Slide 6: Section divider (color) — Core Experience team
('11111111-1111-1111-1111-111111111111', 6, 'section-divider-color', '{
  "heading": "Core Experience",
  "accent": "pink"
}'::jsonb),

-- Slide 7: Section divider (color) — Discovery team
('11111111-1111-1111-1111-111111111111', 7, 'section-divider-color', '{
  "heading": "Discovery",
  "accent": "pink"
}'::jsonb),

-- Slide 8: Section divider (color) — Algorithms team
('11111111-1111-1111-1111-111111111111', 8, 'section-divider-color', '{
  "heading": "Algorithms",
  "accent": "blue"
}'::jsonb),

-- Slide 9: OKR — Monetization objective
('11111111-1111-1111-1111-111111111111', 9, 'okr', '{
  "heading": "O2: MC | new functionality for value (part 1)",
  "items": [
    { "title": "KR1: Crush feature on production",          "value": 11.5, "status": "at-risk"   },
    { "title": "KR2: Positive impact on monetization metrics", "value": 84,   "status": "on-track"  },
    { "title": "KR3: Launch annual subscription plan",       "value": 100,  "status": "complete"  }
  ]
}'::jsonb),

-- Slide 10: Team grid — all product teams
('11111111-1111-1111-1111-111111111111', 10, 'team-grid', '{
  "heading": "Teams",
  "members": [
    { "name": "Pivtorak Liubomyr",        "role": "CPO",                          "emoji": "" },
    { "name": "Mysiuk Anastasiia",         "role": "Head of Product Analytics",    "emoji": "" },
    { "name": "Korneichuk Kateryna",       "role": "Product Management Team Lead", "emoji": "" },
    { "name": "Lozianko Maksym",           "role": "Product Design Team Lead",     "emoji": "" },
    { "name": "Buchynska Olha",            "role": "Stream & Value Owner",         "emoji": "" },
    { "name": "Morozov Maksym",            "role": "Backend",                      "emoji": "" },
    { "name": "Vatel Denys",               "role": "Analyst",                      "emoji": "" },
    { "name": "Kitsak Demian",             "role": "iOS",                          "emoji": "" },
    { "name": "Mishchenko Mariia",         "role": "User Research Team Lead",      "emoji": "" },
    { "name": "Stoianov Kyrylo",           "role": "Android",                      "emoji": "" },
    { "name": "Pavlova Mariia",            "role": "Designer",                     "emoji": "" },
    { "name": "Hlukhov Vitalii",           "role": "QA",                           "emoji": "" },
    { "name": "Ishchenko Vladyslav",       "role": "Backend Tech Lead",            "emoji": "" },
    { "name": "Nikolaienko Bohdan",        "role": "Monetization Owner",           "emoji": "" },
    { "name": "Chuhaievskyi Viacheslav",   "role": "QA",                           "emoji": "" },
    { "name": "Shpak Dmytro",              "role": "Backend",                      "emoji": "" },
    { "name": "Semenyshyna Maryna",        "role": "Stream & Core Eng Owner",      "emoji": "" },
    { "name": "Melnyk Oleksandr",          "role": "QA",                           "emoji": "" },
    { "name": "Seliverstov Ihor",          "role": "Analyst",                      "emoji": "" },
    { "name": "Liubyma Alina",             "role": "QA",                           "emoji": "" },
    { "name": "Nezhura Ivan",              "role": "Backend",                      "emoji": "" },
    { "name": "Molchanova Alina",          "role": "Designer",                     "emoji": "" },
    { "name": "Bakuta Oleksandr",          "role": "iOS",                          "emoji": "" },
    { "name": "Pineyro Federico Franco",   "role": "User Researcher",              "emoji": "" },
    { "name": "Korniienko Yehor",          "role": "Android",                      "emoji": "" },
    { "name": "Shoyan Levon",              "role": "Product Manager",              "emoji": "" },
    { "name": "Mariia Herych",             "role": "QA",                           "emoji": "" },
    { "name": "Vladyslav Yakovlev",        "role": "iOS",                          "emoji": "" },
    { "name": "Dmytro Cherevatenko",       "role": "Android",                      "emoji": "" },
    { "name": "Kupchenko Ihor",            "role": "Backend",                      "emoji": "" },
    { "name": "Hrezin Serhii",             "role": "Team Owner",                   "emoji": "" },
    { "name": "Romaniuk Anton",            "role": "Backend",                      "emoji": "" },
    { "name": "Shuliak Anton",             "role": "Analyst",                      "emoji": "" },
    { "name": "Vybornyi Vitalii",          "role": "QA",                           "emoji": "" },
    { "name": "Zakharova Yelyzaveta",      "role": "Analyst",                      "emoji": "" }
  ]
}'::jsonb),

-- Slide 11: Plans — Revenue Stream
('11111111-1111-1111-1111-111111111111', 11, 'plans', '{
  "heading": "Plans",
  "items": [
    { "title": "Plan title here", "description": "", "status": "pending" },
    { "title": "Plan title here", "description": "", "status": "pending" },
    { "title": "Plan title here", "description": "", "status": "pending" }
  ]
}'::jsonb);
