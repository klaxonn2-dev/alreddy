// src/pages/SkillsPage.jsx
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import SkillsManager from '../components/SkillsManager';

export default function SkillsPage() {
  const { orgSlug, projectSlug } = useParams();
  const [ids, setIds] = useState(null);

  useEffect(() => {
    async function resolve() {
      const { data: org } = await supabase
        .from('organizations').select('id').eq('slug', orgSlug).single();
      if (!org) return;
      if (!projectSlug) { setIds({ orgId: org.id }); return; }
      const { data: project } = await supabase
        .from('projects').select('id').eq('slug', projectSlug).eq('org_id', org.id).single();
      if (project) setIds({ orgId: org.id, projectId: project.id });
    }
    resolve();
  }, [orgSlug, projectSlug]);

  if (!ids) return null;

  const levels = [
    { level: 'org', ownerId: ids.orgId, label: 'Org', editable: !ids.projectId },
    ...(ids.projectId
      ? [{ level: 'project', ownerId: ids.projectId, label: 'Project', editable: true }]
      : []),
  ];

  return (
    <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '60px 24px 80px' }}>
      <div style={{ width: '100%', maxWidth: 640, fontFamily: t.font }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px',
        }}>
          Skills
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '0 0 8px' }}>
          {ids.projectId ? 'Project skills' : 'Org skills'}
        </h1>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 32px', lineHeight: 1.5 }}>
          Skills are instructions that shape how Claude generates content.
          Active skills are automatically applied during generation.
        </p>
        <SkillsManager levels={levels} />
      </div>
    </div>
  );
}
