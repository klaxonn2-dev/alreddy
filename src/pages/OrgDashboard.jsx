import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import { useImageColor } from '../hooks/useImageColor';

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function OrgDashboard() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!orgSlug || !user) return;
    setLoading(true);
    supabase
      .from('organizations')
      .select('id, slug, name, plan_limits')
      .eq('slug', orgSlug)
      .single()
      .then(({ data, error }) => {
        if (error || !data) { setLoading(false); return Promise.reject(error); }
        setOrg(data);
        return supabase
          .from('projects')
          .select('id, slug, name, description, avatar_url, created_at')
          .eq('org_id', data.id)
          .order('created_at', { ascending: true });
      })
      .then(({ data }) => {
        if (data) setProjects(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [orgSlug, user]);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 960, margin: '0 auto' }}>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      {/* Header */}
      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', animation: 'fadeUp 250ms cubic-bezier(0.23,1,0.32,1) both' }}>
        <div>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8, margin: 0,
          }}>
            Projects
          </p>
          <h1 style={{
            fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
            color: t.text, margin: '6px 0 0',
          }}>
            Projects
          </h1>
        </div>
        <NewProjectBtn onClick={() => setShowModal(true)} />
      </div>

      {loading ? (
        <ProjectSkeletonGrid />
      ) : projects.length === 0 ? (
        <div style={{ color: t.textMuted, fontSize: 14 }}>No projects yet.</div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 12,
        }}>
          {projects.map((p, i) => (
            <ProjectCard
              key={p.id}
              project={p}
              delay={i * 60}
              onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
            />
          ))}
        </div>
      )}

      {showModal && org && (
        <NewProjectModal
          org={org}
          existingCount={projects.length}
          user={user}
          onClose={() => setShowModal(false)}
          onCreate={(newProject) => {
            setProjects(prev => [...prev, newProject]);
            setShowModal(false);
            navigate(`/app/${orgSlug}/${newProject.slug}`);
          }}
        />
      )}
    </div>
  );
}

function NewProjectBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px',
        background: hov ? t.accentHover : t.accent,
        color: '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      + New project
    </button>
  );
}

function NewProjectModal({ org, existingCount, user, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const slug = toSlug(name);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const limit = org.plan_limits?.max_projects ?? 1;
  const atLimit = existingCount >= limit;

  const handleCreate = async () => {
    if (!slug || busy || atLimit) return;
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase
      .from('projects')
      .insert({ slug, org_id: org.id, name: name.trim(), created_by: user.id })
      .select('id, slug, name, description, created_at')
      .single();
    if (err) { setError(err.message); setBusy(false); return; }
    const { error: pmErr } = await supabase.from('project_members').insert({ project_id: data.id, user_id: user.id, role: 'admin', invited_by: user.id });
    if (pmErr) { setError(pmErr.message); setBusy(false); return; }
    onCreate(data);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          opacity: mounted ? 1 : 0,
          transition: 'opacity 200ms cubic-bezier(0.23,1,0.32,1)',
        }}
      />
      {/* Modal */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: mounted ? 'translate(-50%, -50%) scale(1)' : 'translate(-50%, -50%) scale(0.97)',
        opacity: mounted ? 1 : 0,
        transition: 'opacity 200ms cubic-bezier(0.23,1,0.32,1), transform 200ms cubic-bezier(0.23,1,0.32,1)',
        zIndex: 101, width: 380,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '28px 24px 24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: t.text, margin: 0 }}>
          New project
        </h3>

        {atLimit ? (
          <p style={{ fontSize: 13, color: '#f56565', margin: 0 }}>
            Your plan allows {limit} project{limit !== 1 ? 's' : ''}. Upgrade to create more.
          </p>
        ) : (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="My new project"
              autoFocus
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
              style={{
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '9px 12px',
                fontSize: 14, color: t.text, fontFamily: t.font, outline: 'none',
              }}
              onFocus={e => { e.target.style.borderColor = t.accent; }}
              onBlur={e => { e.target.style.borderColor = t.border; }}
            />
            {name && <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>slug: {slug}</p>}
          </label>
        )}

        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <ModalGhostBtn onClick={onClose}>Cancel</ModalGhostBtn>
          {!atLimit && (
            <ModalPrimaryBtn onClick={handleCreate} disabled={!slug || busy}>
              {busy ? 'Creating…' : 'Create'}
            </ModalPrimaryBtn>
          )}
        </div>
      </div>
    </>
  );
}

function ModalPrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px', background: disabled ? t.surface3 : hov ? t.accentHover : t.accent,
        color: disabled ? t.textMuted : '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}>
      {children}
    </button>
  );
}

function ModalGhostBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px', background: hov ? t.surface2 : 'transparent',
        color: t.textSub, border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}>
      {children}
    </button>
  );
}

function ProjectCard({ project, delay, onClick }) {
  const [hov, setHov] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const accentColor = useImageColor(project.avatar_url);

  useEffect(() => {
    const id = setTimeout(() => setRevealed(true), delay);
    return () => clearTimeout(id);
  }, [delay]);

  const bg = accentColor
    ? `linear-gradient(135deg, rgba(${accentColor},${hov ? 0.18 : 0.13}) 0%, ${hov ? t.surface2 : t.surface1} 65%)`
    : (hov ? t.surface2 : t.surface1);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        textAlign: 'left', padding: '20px', minHeight: 130,
        background: bg,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        opacity: revealed ? 1 : 0,
        transform: `translateY(${revealed ? 0 : 10}px)`,
        transition: `opacity 500ms ${t.ease}, transform 500ms ${t.ease}, background 200ms ${t.ease}`,
      }}
    >
      {/* Avatar */}
      <div style={{
        width: 36, height: 36, borderRadius: t.r.lg,
        background: project.avatar_url ? 'transparent' : t.accentDim,
        border: `1px solid ${project.avatar_url ? t.border : `${t.accent}33`}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, fontWeight: 700, color: t.accent,
        overflow: 'hidden', flexShrink: 0, marginBottom: 14,
      }}>
        {project.avatar_url
          ? <img src={project.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : project.name[0].toUpperCase()
        }
      </div>

      <div>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0 }}>
          {project.name}
        </h3>
        {project.description && (
          <p style={{ fontSize: 12, color: t.textSub, margin: '6px 0 0', lineHeight: 1.5 }}>
            {project.description}
          </p>
        )}
        <p style={{ fontSize: 11, color: t.textMuted, margin: '10px 0 0' }}>
          {new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      </div>
    </button>
  );
}

function ProjectSkeletonGrid() {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
      gap: 12,
    }}>
      <style>{`@keyframes shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }`}</style>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: 20, minHeight: 130,
          display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden',
        }}>
          {['60%', '90%', '40%'].map((w, j) => (
            <div key={j} style={{
              width: w, height: j === 0 ? 15 : 12,
              borderRadius: t.r.sm, background: t.surface3,
              position: 'relative', overflow: 'hidden',
              marginTop: j === 2 ? 'auto' : 0,
            }}>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
                animation: `shimmer 1.8s ${j * 0.15}s linear infinite`,
              }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
