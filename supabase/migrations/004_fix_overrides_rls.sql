-- Allow ALL authenticated users to save slide order (not just copresenter/admin)
DROP POLICY IF EXISTS "overrides_upsert" ON deck_overrides;
DROP POLICY IF EXISTS "overrides_update" ON deck_overrides;
CREATE POLICY "overrides_write" ON deck_overrides FOR ALL TO authenticated USING (true) WITH CHECK (true);
