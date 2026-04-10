-- Allow any authenticated user to read invitations by token (needed for InvitePage)
-- The invitee may not yet be in org_members, so we can't restrict by org membership.
DROP POLICY IF EXISTS "invitations_read_by_token" ON invitations;
CREATE POLICY "invitations_read_by_token"
  ON invitations FOR SELECT
  TO authenticated
  USING (true);
