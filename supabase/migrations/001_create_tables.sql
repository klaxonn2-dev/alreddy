-- Hily Presentation Platform — Phase 1 Schema
-- Run this in Supabase Dashboard → SQL Editor

-- ============================================================
-- 1. DECKS — presentation metadata (replaces manifest.json for new decks)
-- ============================================================
CREATE TABLE IF NOT EXISTS decks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT UNIQUE NOT NULL,
  title       TEXT NOT NULL,
  tagline     TEXT,
  date        DATE DEFAULT CURRENT_DATE,
  accent      TEXT NOT NULL CHECK (accent IN ('lime','pink','blue','violet','coral')),
  owner_id    UUID REFERENCES presentation_users(id),
  status      TEXT DEFAULT 'draft' CHECK (status IN ('draft','live','archived')),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- Index for listing
CREATE INDEX IF NOT EXISTS idx_decks_status ON decks(status);
CREATE INDEX IF NOT EXISTS idx_decks_owner ON decks(owner_id);

-- ============================================================
-- 2. SLIDES — individual slide data, template system core
-- ============================================================
CREATE TABLE IF NOT EXISTS slides (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id     UUID NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  slide_type  TEXT NOT NULL,
  data        JSONB DEFAULT '{}',
  created_by  UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(deck_id, position)
);

-- Fast ordered queries
CREATE INDEX IF NOT EXISTS idx_slides_deck_pos ON slides(deck_id, position);

-- ============================================================
-- 3. PRESENTATION_SESSIONS — live presentation state
-- ============================================================
CREATE TABLE IF NOT EXISTS presentation_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id       UUID NOT NULL REFERENCES decks(id),
  started_by    UUID NOT NULL REFERENCES presentation_users(id),
  current_slide INTEGER DEFAULT 0,
  presenter_id  UUID REFERENCES presentation_users(id),
  is_active     BOOLEAN DEFAULT true,
  started_at    TIMESTAMPTZ DEFAULT now(),
  ended_at      TIMESTAMPTZ
);

-- Only one active session per deck
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_active_deck
  ON presentation_sessions(deck_id) WHERE is_active = true;

-- ============================================================
-- 4. SLIDE_EDITS — version history for undo
-- ============================================================
CREATE TABLE IF NOT EXISTS slide_edits (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slide_id      UUID NOT NULL REFERENCES slides(id) ON DELETE CASCADE,
  previous_data JSONB NOT NULL,
  edited_by     UUID REFERENCES presentation_users(id),
  edit_type     TEXT CHECK (edit_type IN ('manual','ai','reorder')),
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slide_edits_slide ON slide_edits(slide_id, created_at DESC);

-- ============================================================
-- 5. DECK_OVERRIDES — persist reorder for legacy HTML decks
-- ============================================================
CREATE TABLE IF NOT EXISTS deck_overrides (
  deck_slug   TEXT PRIMARY KEY,
  slide_order INTEGER[] NOT NULL,
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 6. ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all new tables
ALTER TABLE decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE presentation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE slide_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE deck_overrides ENABLE ROW LEVEL SECURITY;

-- Helper: check user role
CREATE OR REPLACE FUNCTION user_role(uid UUID)
RETURNS TEXT AS $$
  SELECT role FROM presentation_users WHERE id = uid;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- DECKS: all authenticated read; owner + admin write
CREATE POLICY "decks_select" ON decks FOR SELECT TO authenticated USING (true);
CREATE POLICY "decks_insert" ON decks FOR INSERT TO authenticated WITH CHECK (
  owner_id = auth.uid()
);
CREATE POLICY "decks_update" ON decks FOR UPDATE TO authenticated USING (
  owner_id = auth.uid() OR user_role(auth.uid()) = 'admin'
);
CREATE POLICY "decks_delete" ON decks FOR DELETE TO authenticated USING (
  owner_id = auth.uid() OR user_role(auth.uid()) = 'admin'
);

-- SLIDES: all authenticated read; copresenter + admin write
CREATE POLICY "slides_select" ON slides FOR SELECT TO authenticated USING (true);
CREATE POLICY "slides_insert" ON slides FOR INSERT TO authenticated WITH CHECK (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);
CREATE POLICY "slides_update" ON slides FOR UPDATE TO authenticated USING (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);
CREATE POLICY "slides_delete" ON slides FOR DELETE TO authenticated USING (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);

-- PRESENTATION_SESSIONS: all read; copresenter + admin write
CREATE POLICY "sessions_select" ON presentation_sessions FOR SELECT TO authenticated USING (true);
CREATE POLICY "sessions_insert" ON presentation_sessions FOR INSERT TO authenticated WITH CHECK (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);
CREATE POLICY "sessions_update" ON presentation_sessions FOR UPDATE TO authenticated USING (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);

-- SLIDE_EDITS: all read; copresenter + admin insert
CREATE POLICY "edits_select" ON slide_edits FOR SELECT TO authenticated USING (true);
CREATE POLICY "edits_insert" ON slide_edits FOR INSERT TO authenticated WITH CHECK (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);

-- DECK_OVERRIDES: all read; copresenter + admin write
CREATE POLICY "overrides_select" ON deck_overrides FOR SELECT TO authenticated USING (true);
CREATE POLICY "overrides_upsert" ON deck_overrides FOR INSERT TO authenticated WITH CHECK (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);
CREATE POLICY "overrides_update" ON deck_overrides FOR UPDATE TO authenticated USING (
  user_role(auth.uid()) IN ('copresenter', 'admin')
);

-- ============================================================
-- 7. AUTO-UPDATE updated_at TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_decks_updated_at
  BEFORE UPDATE ON decks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_slides_updated_at
  BEFORE UPDATE ON slides
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 8. ENABLE REALTIME for slides table (live editing sync)
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE slides;
ALTER PUBLICATION supabase_realtime ADD TABLE presentation_sessions;
