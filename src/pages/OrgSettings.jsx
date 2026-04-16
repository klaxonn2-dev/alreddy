import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import ImageUploader from '../components/ImageUploader';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import Button from '../components/Button';
import Input from '../components/Input';

export default function OrgSettings() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    if (!orgSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id, name, slug, plan, plan_limits, logo_url')
        .eq('slug', orgSlug)
        .single();
      if (!orgData) { setLoading(false); return; }
      setOrg(orgData);
      setName(orgData.name);
      setLoading(false);
    }
    load();
  }, [orgSlug, user]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const handleSaveName = async () => {
    if (!org || !name.trim() || name === org.name) return;
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('organizations')
      .update({ name: name.trim() })
      .eq('id', org.id);
    if (err) { setError(err.message); setSaving(false); return; }
    setOrg(prev => ({ ...prev, name: name.trim() }));
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    const { error: err } = await supabase.from('organizations').delete().eq('id', org.id);
    if (err) { setError(err.message); setDeleting(false); setShowDeleteModal(false); return; }
    navigate('/app', { replace: true });
  };

  if (loading) return <Spinner />;
  if (!org) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
      Organization not found.
    </div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          Organization
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Settings
        </h1>
      </div>

      <Section title="General">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Logo</span>
          <ImageUploader
            currentUrl={org.logo_url}
            storagePath={`orgs/${org.id}/logo`}
            shape="rect"
            size={72}
            onSave={async (url) => {
              await supabase.from('organizations').update({ logo_url: url }).eq('id', org.id);
              setOrg(prev => ({ ...prev, logo_url: url }));
            }}
          />
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Organization name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleSaveName(); }} />
            <Button onClick={handleSaveName} busy={saving} disabled={!name.trim() || name === org.name}>
              {saved ? 'Saved' : 'Save'}
            </Button>
          </div>
        </label>
        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
      </Section>

      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete organization</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all projects, decks, and members.
            </p>
          </div>
          <Button variant="danger" onClick={() => setShowDeleteModal(true)}>Delete</Button>
        </div>
      </Section>

      {showDeleteModal && (
        <ConfirmDeleteModal
          title="Delete organization"
          name={org.name}
          description={`This will permanently delete "${org.name}", all its projects, decks, and remove all members. This action cannot be undone.`}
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
        borderRadius: t.r['2xl'],
        padding: '20px 24px',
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
