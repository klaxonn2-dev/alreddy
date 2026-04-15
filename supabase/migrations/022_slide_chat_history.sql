-- supabase/migrations/022_slide_chat_history.sql
CREATE TABLE slide_chat_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id uuid NOT NULL REFERENCES template_sections(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('user','assistant')),
  content    text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_slide_chat_section ON slide_chat_messages (section_id, created_at);

ALTER TABLE slide_chat_messages ENABLE ROW LEVEL SECURITY;

-- Edge function uses service role key, so no RLS policies needed for edge function access.
-- Frontend direct reads (history display on mount) use anon/user JWT:
DROP POLICY IF EXISTS "slide_chat_select_own" ON slide_chat_messages;
CREATE POLICY "slide_chat_select_own"
  ON slide_chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_id AND pm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "slide_chat_delete_own" ON slide_chat_messages;
CREATE POLICY "slide_chat_delete_own"
  ON slide_chat_messages FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_id AND pm.user_id = auth.uid()
    )
  );
