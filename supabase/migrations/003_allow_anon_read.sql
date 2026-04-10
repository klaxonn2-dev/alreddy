-- Allow anonymous (unauthenticated) read access to decks and slides.
-- The deck-renderer.html runs inside an iframe without auth session,
-- so it needs anon SELECT policies.

CREATE POLICY "decks_select_anon" ON decks FOR SELECT TO anon USING (true);
CREATE POLICY "slides_select_anon" ON slides FOR SELECT TO anon USING (true);
CREATE POLICY "overrides_select_anon" ON deck_overrides FOR SELECT TO anon USING (true);
CREATE POLICY "sessions_select_anon" ON presentation_sessions FOR SELECT TO anon USING (true);
