-- Allow an authenticated user to add themselves to org_members when a valid
-- unexpired invitation exists for that org. This is needed for InvitePage to work
-- (the invitee is not yet an org member, so the existing admin-only policy blocks them).
DROP POLICY IF EXISTS "org_members_insert_via_invite" ON org_members;
CREATE POLICY "org_members_insert_via_invite"
  ON org_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM invitations
      WHERE invitations.org_id = org_members.org_id
        AND invitations.accepted_at IS NULL
        AND invitations.expires_at > now()
    )
  );

-- Allow an authenticated user to add themselves to project_members when a valid
-- unexpired invitation exists for that project.
DROP POLICY IF EXISTS "project_members_insert_via_invite" ON project_members;
CREATE POLICY "project_members_insert_via_invite"
  ON project_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM invitations
      WHERE invitations.project_id = project_members.project_id
        AND invitations.accepted_at IS NULL
        AND invitations.expires_at > now()
    )
  );
