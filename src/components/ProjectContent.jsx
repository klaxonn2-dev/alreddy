import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors } from '../tokens';
import { PencilSimple, Plus } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import ConfirmDeleteModal from './ConfirmDeleteModal';

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── Template card ─────────────────────────────────────────── */
function TemplateCard({ template, onClick, onDelete, delay = 0 }) {
  const [revealed, setRevealed] = useState(false);
  const [hov, setHov] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const cardRef = useRef(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setRevealed(true); io.disconnect(); } },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={cardRef}
      style={{
        position: 'relative',
        transform: `translateY(${revealed ? 0 : 12}px)`,
        opacity: revealed ? 1 : 0,
        transition: `opacity 600ms ${t.ease}, transform 600ms ${t.ease}`,
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
        style={{
          display: 'flex', flexDirection: 'column',
          textAlign: 'left',
          background: t.surface1,
          border: `1px solid ${hov ? t.borderHover : t.border}`,
          borderRadius: t.r['2xl'],
          cursor: 'pointer', fontFamily: t.font,
          transition: 'border-color 200ms ease',
        }}
      >
        {/* Content */}
        <div style={{ padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: t.text, margin: 0, letterSpacing: '-0.01em' }}>
            {template.name}
          </h3>
          <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
            {formatDate(template.created_at)}
          </p>
        </div>
      </div>

      {/* Three-dot button */}
      <button
        onClick={(e) => { e.stopPropagation(); setMenuPos({ x: e.clientX, y: e.clientY }); }}
        style={{
          position: 'absolute', top: 8, right: 8,
          width: 26, height: 26,
          background: 'rgba(0,0,0,0.45)',
          border: 'none', borderRadius: t.r.md,
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2.5,
          opacity: hov ? 1 : 0,
          transition: 'opacity 150ms ease',
          backdropFilter: 'blur(4px)',
          zIndex: 2,
        }}
      >
        {[0, 1, 2].map(i => (
          <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: '#fff', flexShrink: 0 }} />
        ))}
      </button>

      {menuPos && (
        <CardContextMenu
          pos={menuPos}
          onClose={() => setMenuPos(null)}
          onOpen={() => { onClick(); setMenuPos(null); }}
          onDelete={onDelete ? () => { onDelete(); setMenuPos(null); } : null}
        />
      )}
    </div>
  );
}


function ContextMenuItem({ children, onClick, danger }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '7px 10px',
        background: hov ? (danger ? 'rgba(245,101,101,0.08)' : t.surface2) : 'transparent',
        border: 'none', borderRadius: t.r.md,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13, color: danger ? '#f56565' : t.textSub,
        transition: 'background 150ms',
      }}
    >
      {children}
    </button>
  );
}

function CardContextMenu({ pos, onClose, onOpen, onDelete }) {
  const ref = useRef(null);

  useEffect(() => {
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 140;
  const menuHeight = onDelete ? 76 : 40;
  const x = pos.x + menuWidth > window.innerWidth ? pos.x - menuWidth : pos.x;
  const y = pos.y + menuHeight > window.innerHeight ? pos.y - menuHeight : pos.y;

  return createPortal(
    <div
      ref={ref}
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed', top: y, left: x,
        zIndex: 1000,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r.xl,
        padding: 4,
        minWidth: menuWidth,
        boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
        fontFamily: t.font,
      }}
    >
      <ContextMenuItem onClick={onOpen}>Open</ContextMenuItem>
      {onDelete && (
        <>
          <div style={{ height: 1, background: t.border, margin: '3px 4px' }} />
          <ContextMenuItem onClick={onDelete} danger>Delete</ContextMenuItem>
        </>
      )}
    </div>,
    document.body
  );
}

/* ── Section header ────────────────────────────────────────── */
function SectionHeader({ title, action }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
      <h2 style={{
        fontSize: 13, fontWeight: 600, color: t.text,
        margin: 0, letterSpacing: '-0.01em',
      }}>
        {title}
      </h2>
      {action && <div>{action}</div>}
    </div>
  );
}

/* ── CTA Button ────────────────────────────────────────────── */
function CtaButton({ children, onClick, primary, disabled, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '7px 14px',
        background: disabled
          ? t.surface2
          : primary
            ? (hov ? t.accentHover : t.accent)
            : (hov ? t.surface3 : t.surface2),
        color: disabled ? t.textMuted : primary ? t.btnPrimaryText : t.textSub,
        border: primary && !disabled ? 'none' : `1px solid ${hov && !disabled ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.99)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 6,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {children}
    </button>
  );
}

/* ── Skeleton ──────────────────────────────────────────────── */
function SkeletonCard({ tall }) {
  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], overflow: 'hidden',
    }}>
      <style>{`@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}`}</style>
      {tall && (
        <div style={{ aspectRatio: '16/9', background: t.surface2, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.035),transparent)', animation: 'shimmer 1.8s linear infinite' }} />
        </div>
      )}
      <div style={{ padding: tall ? '12px 14px' : '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {['40%', '70%', '30%'].map((w, i) => (
          <div key={i} style={{ width: w, height: i === 1 ? 13 : 10, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.035),transparent)', animation: `shimmer 1.8s ${i * 0.12}s linear infinite` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Presentation card ─────────────────────────────────────── */
function PresentationCard({ presentation, onClick, onDelete, delay = 0 }) {
  const [revealed, setRevealed] = useState(false);
  const [hov, setHov] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const cardRef = useRef(null);
  const color = accentColors[presentation.templates?.accent] || t.accent;

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setRevealed(true); io.disconnect(); } },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isAuto = presentation.source === 'scheduled';

  return (
    <div
      ref={cardRef}
      style={{
        position: 'relative',
        transform: `translateY(${revealed ? 0 : 12}px)`,
        opacity: revealed ? 1 : 0,
        transition: `opacity 600ms ${t.ease}, transform 600ms ${t.ease}`,
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
        style={{
          display: 'flex', flexDirection: 'column',
          background: t.surface1,
          border: `1px solid ${hov ? t.borderHover : t.border}`,
          borderRadius: t.r['2xl'],
          cursor: 'pointer', fontFamily: t.font,
          transition: 'border-color 200ms ease',
          overflow: 'hidden',
        }}
      >
        {/* Color strip */}
        <div style={{
          height: 4,
          background: `linear-gradient(90deg, ${color}80, ${color}20)`,
          flexShrink: 0,
        }} />

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Header row */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <h3 style={{ fontSize: 13, fontWeight: 600, color: t.text, margin: '0 0 3px', letterSpacing: '-0.01em' }}>
                {presentation.name}
              </h3>
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
                {presentation.templates?.name || 'Unknown template'}
              </p>
            </div>
            <span style={{
              fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
              padding: '2px 6px', borderRadius: t.r.sm, flexShrink: 0,
              background: isAuto ? 'rgba(72,187,120,0.12)' : 'rgba(99,179,237,0.12)',
              border: `1px solid ${isAuto ? 'rgba(72,187,120,0.25)' : 'rgba(99,179,237,0.25)'}`,
              color: isAuto ? '#9ae6b4' : '#90cdf4',
            }}>
              {isAuto ? 'auto' : 'manual'}
            </span>
          </div>

          {/* Date */}
          {presentation.scheduled_for && (
            <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
              {new Date(presentation.scheduled_for).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
          )}
        </div>
      </div>

      {/* Three-dot button */}
      <button
        onClick={(e) => { e.stopPropagation(); setMenuPos({ x: e.clientX, y: e.clientY }); }}
        style={{
          position: 'absolute', top: 12, right: 12,
          width: 26, height: 26,
          background: 'rgba(0,0,0,0.45)',
          border: 'none', borderRadius: t.r.md,
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2.5,
          opacity: hov ? 1 : 0,
          transition: 'opacity 150ms ease',
          backdropFilter: 'blur(4px)',
          zIndex: 2,
        }}
      >
        {[0, 1, 2].map(i => (
          <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: '#fff', flexShrink: 0 }} />
        ))}
      </button>

      {menuPos && (
        <CardContextMenu
          pos={menuPos}
          onClose={() => setMenuPos(null)}
          onOpen={() => { onClick(); setMenuPos(null); }}
          onDelete={onDelete ? () => { onDelete(); setMenuPos(null); } : null}
        />
      )}
    </div>
  );
}

/* ── New Presentation Modal ────────────────────────────────── */
function NewPresentationModal({ projectId, onClose, onCreated }) {
  const { user } = useAuth();
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  useEffect(() => {
    supabase
      .from('templates')
      .select('id, name, accent, slug, status, version')
      .eq('project_id', projectId)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setTemplates(data || []);
        if (data?.length) setSelectedTemplateId(data[0].id);
        setLoadingTemplates(false);
      });
  }, [projectId]);

  // Auto-create immediately when there is exactly one published template
  useEffect(() => {
    if (!loadingTemplates && templates.length === 1) {
      doCreate(templates[0]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingTemplates]);

  const doCreate = async (selectedTemplate) => {
    setBusy(true);
    const name = `Presentation — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const { data, error } = await supabase
      .from('presentations')
      .insert({
        template_id: selectedTemplate.id,
        project_id: projectId,
        name,
        source: 'manual',
        created_by: user?.id ?? null,
        template_version: selectedTemplate.version || 1,
      })
      .select('id, name, source, scheduled_for, created_at, template_id, templates(name, accent)')
      .single();
    setBusy(false);
    if (!error && data) onCreated(data);
  };

  const handleCreate = () => {
    const tmpl = templates.find(tmpl => tmpl.id === selectedTemplateId);
    if (tmpl) doCreate(tmpl);
  };

  // Single template: just show a creating state, auto-submit handled by effect
  if (!loadingTemplates && templates.length === 1) {
    return createPortal(
      <>
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.65)' }} />
        <div style={{
          position: 'fixed', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 101, width: 280,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: '24px',
          fontFamily: t.font, color: t.textMuted, fontSize: 13, textAlign: 'center',
        }}>
          Creating presentation…
        </div>
      </>,
      document.body
    );
  }

  return createPortal(
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.65)' }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 101, width: 360,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: t.text, margin: 0 }}>New presentation</h3>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, color: t.textSub }}>Template</span>
          {loadingTemplates ? (
            <div style={{ fontSize: 12, color: t.textMuted }}>Loading…</div>
          ) : templates.length === 0 ? (
            <div style={{ fontSize: 12, color: t.textMuted }}>No published templates in this project yet.</div>
          ) : (
            <select
              autoFocus
              value={selectedTemplateId}
              onChange={e => setSelectedTemplateId(e.target.value)}
              style={{
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '9px 12px',
                fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
              }}
            >
              {templates.map(tmpl => (
                <option key={tmpl.id} value={tmpl.id}>{tmpl.name}</option>
              ))}
            </select>
          )}
        </label>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px', background: 'transparent',
              color: t.textSub, border: `1px solid ${t.border}`,
              borderRadius: t.r.lg, fontSize: 13, fontFamily: t.font, cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!selectedTemplateId || busy || loadingTemplates}
            style={{
              padding: '8px 18px',
              background: (!selectedTemplateId || busy || loadingTemplates) ? t.surface3 : t.accent,
              color: (!selectedTemplateId || busy || loadingTemplates) ? t.textMuted : t.btnPrimaryText,
              border: 'none', borderRadius: t.r.lg,
              fontSize: 13, fontWeight: 600, fontFamily: t.font,
              cursor: (!selectedTemplateId || busy || loadingTemplates) ? 'default' : 'pointer',
            }}
          >
            {busy ? 'Creating…' : 'Create'}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}

/* ── Main component ────────────────────────────────────────── */
export default function ProjectContent({ projectId, projectName, orgSlug, projectSlug, planLimits }) {
  const navigate = useNavigate();
  const [templates,  setTemplates]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [presentations, setPresentations] = useState([]);
  const [showNewPresModal, setShowNewPresModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'template'|'presentation', item }
  const [deleteBusy, setDeleteBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!projectId) return;

    const [templatesRes, presentationsRes] = await Promise.allSettled([
      supabase
        .from('templates')
        .select('id, slug, name, accent, created_at')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),

      supabase
        .from('presentations')
        .select('id, name, source, scheduled_for, created_at, template_id, templates(name, accent)')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),
    ]);

    if (templatesRes.status === 'fulfilled' && templatesRes.value?.data) {
      setTemplates(templatesRes.value.data);
    }
    if (presentationsRes.status === 'fulfilled' && presentationsRes.value?.data) {
      setPresentations(presentationsRes.value.data);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleDeleteTemplate = useCallback(async (tmpl) => {
    setDeleteBusy(true);
    const { error } = await supabase.from('templates').delete().eq('id', tmpl.id);
    if (!error) setTemplates(prev => prev.filter(t => t.id !== tmpl.id));
    setDeleteBusy(false);
    setDeleteTarget(null);
  }, []);

  const handleDeletePresentation = useCallback(async (pres) => {
    setDeleteBusy(true);
    const { error } = await supabase.from('presentations').delete().eq('id', pres.id);
    if (!error) setPresentations(prev => prev.filter(p => p.id !== pres.id));
    setDeleteBusy(false);
    setDeleteTarget(null);
  }, []);

  const maxTemplates = planLimits?.max_templates ?? Infinity;
  const templatesFull = maxTemplates !== -1 && !loading && templates.length >= maxTemplates;

  return (
    <div style={{ flex: 1, background: t.bg, fontFamily: t.font, color: t.text }}>
      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 32px 80px' }}>

        {/* Page header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 40 }}>
          <div>
            <p style={{
              fontSize: 11, fontWeight: 600, color: t.textMuted,
              textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0,
            }}>
              Project
            </p>
            <h1 style={{
              fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
              color: t.text, margin: '6px 0 0',
            }}>
              {projectName}
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <CtaButton
              disabled={templatesFull}
              title={templatesFull ? `Free plan allows ${maxTemplates} template` : undefined}
              onClick={() => !templatesFull && navigate(`/app/${orgSlug}/${projectSlug}/create-template`)}
            >
              <PencilSimple size={13} weight="bold" />
              Generate template
            </CtaButton>
          </div>
        </div>

        {/* Templates section */}
        <section style={{ marginBottom: 48 }}>
          <SectionHeader title="Templates" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {loading
              ? [0, 1].map(i => <SkeletonCard key={i} />)
              : templates.map((tmpl, i) => (
                <TemplateCard
                  key={tmpl.id}
                  template={tmpl}
                  delay={i * 60}
                  onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${tmpl.slug}`)}
                  onDelete={() => setDeleteTarget({ type: 'template', item: tmpl })}
                />
              ))
            }
            {!loading && !templatesFull && (
              <AddCard
                label="New template"
                onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/create-template`)}
              />
            )}
          </div>
        </section>

        {/* Presentations section */}
        <section style={{ marginBottom: 48 }}>
          <SectionHeader
            title="Presentations"
            action={
              <CtaButton onClick={() => setShowNewPresModal(true)}>
                <Plus size={13} weight="bold" />
                New presentation
              </CtaButton>
            }
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {loading
              ? [0, 1].map(i => <SkeletonCard key={i} />)
              : presentations.map((pres, i) => (
                <PresentationCard
                  key={pres.id}
                  presentation={pres}
                  delay={i * 60}
                  onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/presentations/${pres.id}`)}
                  onDelete={() => setDeleteTarget({ type: 'presentation', item: pres })}
                />
              ))
            }
            {!loading && (
              <AddCard
                label="New presentation"
                onClick={() => setShowNewPresModal(true)}
              />
            )}
          </div>
        </section>

        {showNewPresModal && (
          <NewPresentationModal
            projectId={projectId}
            onClose={() => setShowNewPresModal(false)}
            onCreated={(pres) => {
              setPresentations(prev => [pres, ...prev]);
              setShowNewPresModal(false);
              navigate(`/app/${orgSlug}/${projectSlug}/presentations/${pres.id}`);
            }}
          />
        )}

        {deleteTarget && (
          <ConfirmDeleteModal
            title={deleteTarget.type === 'template' ? 'Delete template' : 'Delete presentation'}
            name={deleteTarget.item.name}
            description={
              deleteTarget.type === 'template'
                ? 'This will permanently delete the template and all its sections.'
                : 'This will permanently delete the presentation and all its fill data.'
            }
            busy={deleteBusy}
            onConfirm={() => {
              if (deleteTarget.type === 'template') handleDeleteTemplate(deleteTarget.item);
              else handleDeletePresentation(deleteTarget.item);
            }}
            onClose={() => !deleteBusy && setDeleteTarget(null)}
          />
        )}

      </main>
    </div>
  );
}

function AddCard({ label, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 10, width: '100%',
        background: hov ? t.surface2 : 'transparent',
        border: `1px dashed ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        padding: '28px 16px',
        transition: t.trans,
        minHeight: 88,
      }}
    >
      <div style={{
        width: 30, height: 30, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: hov ? t.surface3 : t.surface2,
        border: `1px solid ${t.border}`,
        fontSize: 18, color: t.textMuted,
        transition: t.trans,
      }}>+</div>
      <span style={{ fontSize: 12, color: t.textMuted }}>{label}</span>
    </button>
  );
}
