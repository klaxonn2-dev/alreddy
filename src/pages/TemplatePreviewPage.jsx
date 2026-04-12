import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors } from '../tokens';

function toSlug(s) {
  const base = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40);
  return `tmpl-${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function TemplatePreviewPage() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate] = useState(null);
  const [fills, setFills]       = useState([]);  // sorted by order_index
  const [loading, setLoading]   = useState(true);
  const [assembling, setAssembling] = useState(false);
  const [error, setError]       = useState('');

  const sensors = useSensors(useSensor(PointerSensor));

  const fetchData = useCallback(async () => {
    if (!orgSlug || !projectSlug || !templateSlug) return;

    const { data: tmpl } = await supabase
      .from('templates')
      .select('id, name, slug, project_id, projects!inner(slug, organizations!inner(slug))')
      .eq('slug', templateSlug)
      .eq('projects.slug', projectSlug)
      .eq('projects.organizations.slug', orgSlug)
      .single();

    if (!tmpl) { setLoading(false); return; }
    setTemplate(tmpl);

    // Fetch fills with section names, only ready ones
    const { data } = await supabase
      .from('section_fills')
      .select(`
        id, team_name, status, slides, order_index,
        template_sections!inner ( name, order_index )
      `)
      .eq('template_sections.template_id', tmpl.id)
      .eq('status', 'ready')
      .order('order_index');

    if (data) {
      // Sort by section order_index as primary, fill order_index as secondary
      const sorted = [...data].sort((a, b) => {
        const secA = a.template_sections?.order_index ?? 0;
        const secB = b.template_sections?.order_index ?? 0;
        return secA !== secB ? secA - secB : a.order_index - b.order_index;
      });
      setFills(sorted);
    }
    setLoading(false);
  }, [orgSlug, projectSlug, templateSlug]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Reorder fills (drag)
  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = fills.findIndex(f => f.id === active.id);
    const newIdx = fills.findIndex(f => f.id === over.id);
    const reordered = arrayMove(fills, oldIdx, newIdx);
    setFills(reordered);
    await Promise.all(
      reordered.map((f, i) =>
        supabase.from('section_fills').update({ order_index: i }).eq('id', f.id)
      )
    );
  };

  // Reorder slides within a fill
  const reorderSlides = async (fillId, slides) => {
    setFills(prev => prev.map(f => f.id === fillId ? { ...f, slides } : f));
    await supabase.from('section_fills').update({ slides }).eq('id', fillId);
  };

  // Assemble → create deck
  const assemble = async () => {
    if (!fills.length || assembling) return;
    setAssembling(true);
    setError('');

    const allSlides = fills.flatMap(f => f.slides || []);
    const slug = toSlug(template.name);

    const { data: deckRow, error: deckErr } = await supabase
      .from('decks')
      .insert({
        slug,
        title: template.name,
        tagline: 'Assembled from template',
        accent: 'coral',
        project_id: template.project_id,
        owner_id: user.id,
        status: 'draft',
        date: new Date().toISOString().slice(0, 10),
      })
      .select('id, slug')
      .single();

    if (deckErr || !deckRow) {
      setError(deckErr?.message || 'Failed to create deck');
      setAssembling(false);
      return;
    }

    const slideRows = allSlides.map((s, i) => ({
      deck_id: deckRow.id,
      position: i,
      slide_type: s.type,
      data: s.data,
      created_by: user.id,
    }));

    const { error: slidesErr } = await supabase.from('slides').insert(slideRows);

    if (slidesErr) {
      setError(slidesErr.message);
      await supabase.from('decks').delete().eq('id', deckRow.id);
      setAssembling(false);
      return;
    }

    navigate(`/g/${deckRow.slug}`);
  };

  if (loading) return <Spinner />;
  if (!template) return <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Not found.</div>;

  const totalSlides = fills.reduce((n, f) => n + (f.slides?.length || 0), 0);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 720, margin: '0 auto' }}>
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)} />

      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {template.name}
          </h1>
          <p style={{ fontSize: 13, color: t.textMuted, margin: '4px 0 0' }}>
            {fills.length} section{fills.length !== 1 ? 's' : ''} · {totalSlides} slides
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            onClick={assemble}
            disabled={!fills.length || assembling}
            style={{
              padding: '9px 20px',
              background: (!fills.length || assembling) ? t.surface2 : t.accent,
              color: (!fills.length || assembling) ? t.textMuted : '#000',
              border: 'none', borderRadius: t.r.lg,
              fontSize: 13, fontWeight: 600, fontFamily: t.font,
              cursor: (!fills.length || assembling) ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {assembling ? (
              <><InlineSpinner light />Assembling…</>
            ) : (
              <>Assemble deck ({totalSlides} slides)</>
            )}
          </button>
          {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
        </div>
      </div>

      {fills.length === 0 && (
        <div style={{
          padding: 40, textAlign: 'center',
          background: t.surface1, border: `1px dashed ${t.border}`,
          borderRadius: t.r['2xl'], color: t.textMuted, fontSize: 13,
        }}>
          No ready sections yet.{' '}
          <button
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: t.accent, fontSize: 13, fontFamily: t.font }}
          >
            Fill sections →
          </button>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={fills.map(f => f.id)} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {fills.map(fill => (
              <SortableFillBlock
                key={fill.id}
                fill={fill}
                onReorderSlides={(slides) => reorderSlides(fill.id, slides)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

/* ── SortableFillBlock ───────────────────────────────────────── */
function SortableFillBlock({ fill, onReorderSlides }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: fill.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const sensors = useSensors(useSensor(PointerSensor));
  const slides = fill.slides || [];

  const handleSlidesDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = slides.findIndex((_, i) => `${fill.id}-${i}` === active.id);
    const newIdx = slides.findIndex((_, i) => `${fill.id}-${i}` === over.id);
    onReorderSlides(arrayMove(slides, oldIdx, newIdx));
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Section header with drag handle */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 16px', borderBottom: `1px solid ${t.border}`,
          background: t.surface2,
        }}>
          <span
            {...attributes} {...listeners}
            style={{ color: t.textMuted, fontSize: 14, cursor: 'grab', userSelect: 'none' }}
          >⠿</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: t.text, flex: 1 }}>
            {fill.template_sections?.name || 'Section'}
          </span>
          <span style={{ fontSize: 11, color: t.textMuted }}>{fill.team_name}</span>
          <span style={{ fontSize: 11, color: t.textMuted }}>
            {slides.length} slide{slides.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Slides list with inner DnD */}
        <div style={{ padding: '10px 12px' }}>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSlidesDragEnd}>
            <SortableContext
              items={slides.map((_, i) => `${fill.id}-${i}`)}
              strategy={verticalListSortingStrategy}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {slides.map((slide, i) => (
                  <SortableSlideRow key={`${fill.id}-${i}`} id={`${fill.id}-${i}`} slide={slide} index={i} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </div>
    </div>
  );
}

function SortableSlideRow({ id, slide, index }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '6px 8px', borderRadius: t.r.md,
        background: isDragging ? t.surface3 : 'transparent',
      }}
    >
      <span
        {...attributes} {...listeners}
        style={{ color: t.textMuted, fontSize: 12, cursor: 'grab', userSelect: 'none', flexShrink: 0 }}
      >⠿</span>
      <span style={{ fontSize: 11, color: t.textMuted, flexShrink: 0, width: 18 }}>{index + 1}</span>
      <span style={{
        fontSize: 11, padding: '2px 7px', borderRadius: t.r.sm,
        background: t.surface2, border: `1px solid ${t.border}`, color: t.textSub,
      }}>
        {slide.type}
      </span>
      {slide.data?.heading && (
        <span style={{ fontSize: 12, color: t.textSub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {slide.data.heading}
        </span>
      )}
    </div>
  );
}

function InlineSpinner({ light }) {
  return (
    <>
      <style>{`@keyframes tpp-spin{to{transform:rotate(360deg)}}`}</style>
      <span style={{
        width: 10, height: 10, borderRadius: '50%',
        border: `1.5px solid ${light ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)'}`,
        borderTopColor: light ? '#000' : '#fff',
        display: 'inline-block', animation: 'tpp-spin 0.7s linear infinite',
      }} />
    </>
  );
}

function Spinner() {
  return (
    <div style={{ padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}
