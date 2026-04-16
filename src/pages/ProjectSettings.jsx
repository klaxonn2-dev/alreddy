import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import ImageUploader from '../components/ImageUploader';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import Button from '../components/Button';
import Input from '../components/Input';

export default function ProjectSettings() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    return () => { if (savedTimerRef.current) clearTimeout(savedTimerRef.current); };
  }, []);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: proj } = await supabase
        .from('projects')
        .select('id, slug, name, org_id, avatar_url, organizations!inner(slug)')
        .eq('organizations.slug', orgSlug)
        .eq('slug', projectSlug)
        .single();
      if (!proj) { setLoading(false); return; }
      setProject(proj);
      setNewName(proj.name);
      setLoading(false);
    }
    load();
  }, [orgSlug, projectSlug, user]);

  const handleRename = async () => {
    if (!project || !newName.trim() || newName === project.name) return;
    setRenaming(true);
    setError('');
    const { error: err } = await supabase
      .from('projects')
      .update({ name: newName.trim() })
      .eq('id', project.id);
    if (err) { setError(err.message); setRenaming(false); return; }
    setProject(prev => ({ ...prev, name: newName.trim() }));
    setRenaming(false);
  };

  const handleDelete = async () => {
    if (!project) return;
    setDeleting(true);
    const { error: err } = await supabase.from('projects').delete().eq('id', project.id);
    if (err) { setError(err.message); setDeleting(false); setShowDeleteModal(false); return; }
    navigate(`/app/${orgSlug}`, { replace: true });
  };

  if (loading) return <Spinner />;
  if (!project) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
      Project not found.
    </div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          {project.name}
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Project settings
        </h1>
      </div>

      <Section title="General">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Avatar</span>
          <ImageUploader
            currentUrl={project.avatar_url}
            storagePath={`projects/${project.id}/avatar`}
            shape="rect"
            size={72}
            onSave={async (url) => {
              await supabase.from('projects').update({ avatar_url: url }).eq('id', project.id);
              setProject(prev => ({ ...prev, avatar_url: url }));
            }}
          />
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleRename(); }} />
            <Button onClick={handleRename} busy={renaming} disabled={!newName.trim() || newName === project.name}>
              Rename
            </Button>
          </div>
        </label>
      </Section>

      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete project</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all decks in this project.
            </p>
          </div>
          <Button variant="danger" onClick={() => setShowDeleteModal(true)}>Delete</Button>
        </div>
      </Section>

      {showDeleteModal && (
        <ConfirmDeleteModal
          title="Delete project"
          name={project.name}
          description={`This will permanently delete "${project.name}" and all its decks. This action cannot be undone.`}
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}

function Section({ title, children, danger }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <p style={{
        fontSize: 11, fontWeight: 600,
        color: danger ? '#f56565' : t.textMuted,
        textTransform: 'uppercase', letterSpacing: '0.08em',
        margin: '0 0 10px 4px',
      }}>{title}</p>
      <div style={{
        background: t.surface1,
        border: `1px solid ${danger ? '#f5656533' : t.border}`,
        borderRadius: t.r['2xl'], padding: '20px 24px',
        display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        {children}
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}
