// src/components/SlideEditorShell.jsx
import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { injectFills } from '../lib/injectFills';
import { t } from '../tokens';

/* Emil Kowalski easing tokens + keyframes */
const EK = {
  spring: 'cubic-bezier(0.16, 1, 0.3, 1)',
  smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
};
let _ekStyled = false;
function ensureEkStyles() {
  if (_ekStyled) return; _ekStyled = true;
  const s = document.createElement('style');
  s.textContent = `
    @keyframes ekMenuIn { from { opacity: 0; transform: scale(0.95) translateY(-4px); } to { opacity: 1; transform: scale(1) translateY(0); } }
    @keyframes ekFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  `;
  document.head.appendChild(s);
}

const RATIOS = {
  '16:9': { w: 1280, h: 720  },
  '4:3':  { w: 1280, h: 960  },
};

const FILM_MIN = 60, FILM_MAX = 160, FILM_DEFAULT = 72;
const CHAT_MIN = 220, CHAT_MAX = 420, CHAT_DEFAULT = 280;
const SNAP_ZONE = 8; // px — snap to default when within this range

function computeSlideScale(slideW, slideH, filmW = FILM_DEFAULT, chatW = CHAT_DEFAULT) {
  const topbar = 48, pad = 64;
  const availW = window.innerWidth - filmW - chatW - pad;
  const availH = window.innerHeight - topbar - pad;
  const containerW = Math.min(960, availW, availH * slideW / slideH);
  return containerW / slideW;
}

/** Force root element to fill iframe viewport + fade-in to hide font loading flash. */
const ADAPTIVE_CSS = '<style>body{margin:0}body>:first-child{width:100vw!important;height:100vh!important;min-height:100vh!important;box-sizing:border-box!important}</style>';
function adaptiveHtml(html) {
  return html ? ADAPTIVE_CSS + html : html;
}

/** Compute new sections order after drag-and-drop. */
function computeNewOrder(sections, dragId, targetId, dropEdge) {
  if (!dragId || dragId === targetId) return sections;
  const dragSec = sections.find(s => s.id === dragId);
  if (!dragSec) return sections;

  let moved;
  if (dragSec.type === 'section') {
    const hi = sections.indexOf(dragSec);
    moved = [dragSec];
    let i = hi + 1;
    while (i < sections.length && sections[i].type !== 'section') moved.push(sections[i++]);
  } else {
    moved = [dragSec];
  }

  const movedIds = new Set(moved.map(s => s.id));
  const rest = sections.filter(s => !movedIds.has(s.id));
  const ti = rest.findIndex(s => s.id === targetId);
  if (ti === -1) return [...rest, ...moved];
  const at = dropEdge === 'before' ? ti : ti + 1;
  const result = [...rest];
  result.splice(at, 0, ...moved);
  return result;
}

/**
 * Shared layout for template authoring and presentation filling.
 *
 * Props:
 *   sections           — template_sections rows
 *   activeSectionId    — id shown in canvas
 *   onSectionChange    — (id) => void
 *   selectedSectionIds — string[]
 *   onSelectionChange  — (ids: string[]) => void
 *   onAddSlide / onAddSection / onDeleteSection / onWrapInSection / onRenameSection
 *   onReorder          — (newSections) => void  — drag-and-drop callback
 *   aspectRatio        — '16:9' | '4:3'  (default '16:9')
 *   rightPanel / topbar / currentInputs
 */
export default function SlideEditorShell({
  sections,
  activeSectionId,
  onSectionChange,
  selectedSectionIds,
  onSelectionChange,
  rightPanel,
  topbar,
  onAddSlide,
  onAddSection,
  onDeleteSection,
  onWrapInSection,
  onRenameSection,
  onReorder,
  aspectRatio = '16:9',
  currentInputs = {},
}) {
  ensureEkStyles();
  const { w: slideW, h: slideH } = RATIOS[aspectRatio] || RATIOS['16:9'];

  const activeSection = sections.find(s => s.id === activeSectionId)
    || sections.find(s => s.type !== 'section')
    || null;
  const renderedHtml = activeSection?.slide_html
    ? adaptiveHtml(injectFills(activeSection.slide_html, currentInputs))
    : '';

  const [filmW,        setFilmW]        = useState(FILM_DEFAULT);
  const [chatW,        setChatW]        = useState(CHAT_DEFAULT);
  const [resizing,     setResizing]     = useState(null); // 'film' | 'chat' | null
  const [filmSnap,     setFilmSnap]     = useState(false);
  const [chatSnap,     setChatSnap]     = useState(false);
  const [scale,        setScale]        = useState(() => computeSlideScale(slideW, slideH));
  const [ctxMenu,      setCtxMenu]      = useState(null);
  const [addMenuPos,   setAddMenuPos]   = useState(null);
  const [rubberRect,   setRubberRect]   = useState(null);
  const [rubberHitIds, setRubberHitIds] = useState([]);
  const [renamingId,   setRenamingId]   = useState(null);
  const [renameValue,  setRenameValue]  = useState('');
  const [dragId,       setDragId]       = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);
  const [dropEdge,     setDropEdge]     = useState('after');
  const [animating,    setAnimating]    = useState(false);

  const rightPanelRef      = useRef(null);
  const filmstripRef       = useRef(null);
  const rubberRef          = useRef(null);
  const prevRatioRef       = useRef(aspectRatio);
  const isDraggingRef      = useRef(false);
  const anchorIdRef        = useRef(null);
  const activeSectionIdRef = useRef(activeSectionId);
  activeSectionIdRef.current = activeSectionId;

  // Group sections for filmstrip rendering
  const groups = useMemo(() => {
    const gs = [];
    let cur = { header: null, slides: [] };
    sections.forEach((s, idx) => {
      if (s.type === 'section') {
        if (cur.header || cur.slides.length > 0) gs.push(cur);
        cur = { header: s, slides: [] };
      } else {
        cur.slides.push({ sec: s, idx });
      }
    });
    if (cur.header || cur.slides.length > 0) gs.push(cur);
    return gs;
  }, [sections]);

  // Thumbnail dimensions — derived from filmstrip width minus padding (6px each side = 12px)
  const outerThumbW = filmW - 12;
  const innerThumbW = outerThumbW - 9; // 3 marginLeft + 2 border + 4 padding
  const outerThumbH = Math.round(outerThumbW * slideH / slideW);
  const innerThumbH = Math.round(innerThumbW * slideH / slideW);

  // Scale + resize — re-runs when aspect ratio changes
  useEffect(() => {
    if (prevRatioRef.current !== aspectRatio) {
      prevRatioRef.current = aspectRatio;
      setAnimating(true);
      const timer = setTimeout(() => setAnimating(false), 420);
      return () => clearTimeout(timer);
    }
  }, [aspectRatio]);

  useEffect(() => {
    setScale(computeSlideScale(slideW, slideH, filmW, chatW));
    const onResize = () => setScale(computeSlideScale(slideW, slideH, filmW, chatW));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [slideW, slideH, filmW, chatW]);

  // Preload Google Fonts from all slides into parent — cached for instant iframe use
  useEffect(() => {
    const els = [];
    const seen = new Set();
    sections.forEach(s => {
      if (!s.slide_html) return;
      const hrefs = s.slide_html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2?\?[^"]+)"/g);
      for (const m of hrefs) {
        const href = m[1];
        if (seen.has(href) || document.querySelector(`link[data-preload-font][href="${CSS.escape(href)}"]`)) continue;
        seen.add(href);
        // Add stylesheet to parent so browser fetches CSS + font files
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-preload-font', '');
        document.head.appendChild(link);
        els.push(link);
        // Hidden text to trigger font file download
        const families = [...href.matchAll(/family=([^&:]+)/g)].map(f => decodeURIComponent(f[1].replace(/\+/g, ' ')));
        families.forEach(fam => {
          const span = document.createElement('span');
          span.style.cssText = `font-family:"${fam}";position:absolute;left:-9999px;visibility:hidden`;
          span.textContent = '.';
          document.body.appendChild(span);
          els.push(span);
        });
      }
    });
    return () => els.forEach(el => el.remove());
  }, [sections]);

  // Sidebar resize drag
  const resizeRef = useRef(null);
  useEffect(() => {
    if (!resizing) return;
    function onMove(e) {
      if (!resizeRef.current) return;
      const dx = e.clientX - resizeRef.current.startX;
      if (resizing === 'film') {
        const raw = Math.min(FILM_MAX, Math.max(FILM_MIN, resizeRef.current.startW + dx));
        const inSnap = Math.abs(raw - FILM_DEFAULT) <= SNAP_ZONE;
        setFilmSnap(inSnap);
        setFilmW(inSnap ? FILM_DEFAULT : raw);
      } else {
        const raw = Math.min(CHAT_MAX, Math.max(CHAT_MIN, resizeRef.current.startW + dx));
        const inSnap = Math.abs(raw - CHAT_DEFAULT) <= SNAP_ZONE;
        setChatSnap(inSnap);
        setChatW(inSnap ? CHAT_DEFAULT : raw);
      }
    }
    function onUp() {
      setFilmSnap(false); setChatSnap(false);
      setResizing(null); resizeRef.current = null;
    }
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing]);

  function startResize(e, which) {
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = { startX: e.clientX, startW: which === 'film' ? filmW : chatW };
    setResizing(which);
  }

  // Delete key
  useEffect(() => {
    if (!onDeleteSection) return;
    function onKeyDown(e) {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (rightPanelRef.current?.contains(document.activeElement)) return;
      if (document.activeElement?.closest('input, textarea')) return;
      if (renamingId) return;
      if (activeSectionId) onDeleteSection(activeSectionId);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onDeleteSection, activeSectionId, renamingId]);

  // Arrow / Space navigation
  useEffect(() => {
    if (!onSectionChange) return;
    function onKeyDown(e) {
      const isNext = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ';
      const isPrev = e.key === 'ArrowLeft'  || e.key === 'ArrowUp';
      if (!isNext && !isPrev) return;
      if (rightPanelRef.current?.contains(document.activeElement)) return;
      if (document.activeElement?.closest('input, textarea, select')) return;
      if (renamingId) return;
      e.preventDefault();
      const slides = sections.filter(s => s.type !== 'section');
      const ci = slides.findIndex(s => s.id === activeSectionId);
      if (ci === -1) return;
      if (isNext && ci < slides.length - 1) {
        const next = slides[ci + 1];
        onSectionChange(next.id);
        onSelectionChange?.([next.id]);
      } else if (isPrev && ci > 0) {
        const prev = slides[ci - 1];
        onSectionChange(prev.id);
        onSelectionChange?.([prev.id]);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sections, activeSectionId, onSectionChange, onSelectionChange, renamingId]);

  // Close context menu
  useEffect(() => {
    if (!ctxMenu) return;
    function onDown() { setCtxMenu(null); }
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [!!ctxMenu]);

  // Close add-menu
  useEffect(() => {
    if (!addMenuPos) return;
    function onDown() { setAddMenuPos(null); }
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [!!addMenuPos]);

  // Global rubber-band
  useEffect(() => {
    if (!onSelectionChange) return;

    function hitTest(x1, y1, x2, y2) {
      const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
      return sections.filter(sec => {
        if (sec.type === 'section') return false;
        const btn = document.getElementById(`thumb-${sec.id}`);
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        return r.right >= minX && r.left <= maxX && r.bottom >= minY && r.top <= maxY;
      });
    }

    function onMouseMove(e) {
      if (!rubberRef.current) return;
      const { startX, startY } = rubberRef.current;
      if (Math.abs(e.clientX - startX) > 4 || Math.abs(e.clientY - startY) > 4) {
        isDraggingRef.current = true;
        setRubberRect({
          left: Math.min(startX, e.clientX), top: Math.min(startY, e.clientY),
          width: Math.abs(e.clientX - startX), height: Math.abs(e.clientY - startY),
        });
        setRubberHitIds(hitTest(startX, startY, e.clientX, e.clientY).map(s => s.id));
      }
    }

    function onMouseUp(e) {
      if (!rubberRef.current) return;
      if (!isDraggingRef.current) {
        const fromPanel = rubberRef.current.fromPanel;
        rubberRef.current     = null;
        isDraggingRef.current = false;
        setRubberHitIds([]);
        if (!fromPanel && !e.ctrlKey && !e.metaKey && !e.shiftKey) onSelectionChange([]);
        return;
      }
      const hit = hitTest(rubberRef.current.startX, rubberRef.current.startY, e.clientX, e.clientY);
      if (hit.length > 0) {
        const ids = hit.map(s => s.id);
        onSelectionChange(ids);
        if (!ids.includes(activeSectionIdRef.current)) onSectionChange?.(ids[0]);
        anchorIdRef.current = ids[ids.length - 1];
      }
      rubberRef.current     = null;
      isDraggingRef.current = false;
      setRubberRect(null);
      setRubberHitIds([]);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup',   onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup',   onMouseUp);
    };
  }, [sections, onSelectionChange, onSectionChange]);

  /* ── Filmstrip thumb click ── */
  function handleThumbClick(e, sec, idx) {
    if (sec.type === 'section') return;
    if (isDraggingRef.current) return;
    e.currentTarget.focus();
    const isMulti = e.metaKey || e.ctrlKey;
    const isShift = e.shiftKey;

    if (isMulti) {
      const cur  = selectedSectionIds || [];
      const next = cur.includes(sec.id) ? cur.filter(id => id !== sec.id) : [...cur, sec.id];
      onSelectionChange?.(next);
      anchorIdRef.current = sec.id;
      return;
    }
    if (isShift && anchorIdRef.current && onSelectionChange) {
      const anchorIdx = sections.findIndex(s => s.id === anchorIdRef.current);
      const min = Math.min(anchorIdx, idx);
      const max = Math.max(anchorIdx, idx);
      const newIds = sections.slice(min, max + 1).filter(s => s.type !== 'section').map(s => s.id);
      onSelectionChange(newIds);
      if (!newIds.includes(activeSectionId)) onSectionChange?.(newIds[0]);
      return;
    }
    onSectionChange?.(sec.id);
    onSelectionChange?.([sec.id]);
    anchorIdRef.current = sec.id;
  }

  /* ── Rubber-band start ── */
  function onRootMouseDown(e) {
    if (e.button !== 0) return;
    if (!onSelectionChange) return;
    if (renamingId) return;
    if (e.target.closest('button, input, textarea, a, select')) return;
    rubberRef.current = {
      startX: e.clientX, startY: e.clientY,
      fromPanel: !!(rightPanelRef.current?.contains(e.target)),
    };
    isDraggingRef.current = false;
  }

  /* ── Section rename ── */
  function startRename(sec) { setRenamingId(sec.id); setRenameValue(sec.name); }
  function commitRename() {
    if (renamingId && renameValue.trim()) onRenameSection?.(renamingId, renameValue.trim());
    setRenamingId(null);
  }
  function cancelRename() { setRenamingId(null); }

  /* ── Drag-and-drop ── */
  const dragIdRef    = useRef(null);
  const dropEdgeRef  = useRef('after');

  function handleDragStart(e, id) {
    dragIdRef.current = id;
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  }
  function handleDragOver(e, targetId) {
    e.preventDefault();
    e.stopPropagation();
    const did = dragIdRef.current;
    if (!did || did === targetId) return;
    e.dataTransfer.dropEffect = 'move';
    const r = e.currentTarget.getBoundingClientRect();
    const edge = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
    dropEdgeRef.current = edge;
    setDropTargetId(targetId);
    setDropEdge(edge);
  }
  function handleDragEnd() {
    dragIdRef.current = null;
    dropEdgeRef.current = 'after';
    setDragId(null);
    setDropTargetId(null);
    setDropEdge('after');
  }
  function handleDrop(e, targetId) {
    e.preventDefault();
    const did = dragIdRef.current;
    if (did && onReorder) {
      const newOrder = computeNewOrder(sections, did, targetId, dropEdgeRef.current);
      if (newOrder !== sections) onReorder(newOrder);
    }
    handleDragEnd();
  }

  function dropLine(id, edge) {
    if (dropTargetId !== id || dropEdge !== edge) return null;
    return <div style={{
      height: 2, background: t.accent, borderRadius: 2,
      margin: '1px 0', flexShrink: 0, pointerEvents: 'none',
      animation: `ekFadeIn 120ms ${EK.spring} both`,
    }} />;
  }

  return (
    <div
      onContextMenu={e => e.preventDefault()}
      onMouseDown={onRootMouseDown}
      style={{
        display: 'flex', flexDirection: 'column', height: '100vh',
        background: t.bg, fontFamily: t.font, color: t.text, overflow: 'hidden',
      }}
    >
      {/* Topbar */}
      <div style={{
        height: 48, flexShrink: 0,
        background: t.bg, borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', padding: '0 16px', gap: 10,
      }}>
        {topbar}
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* ── Filmstrip ── */}
        <div
          ref={filmstripRef}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDropTargetId(null); }}
          style={{
            width: filmW, flexShrink: 0,
            background: t.bg,
            display: 'flex', flexDirection: 'column',
            padding: '10px 6px', gap: 4, overflowY: 'auto',
            position: 'relative', userSelect: 'none',
            transition: filmSnap ? 'none' : `width 180ms ${EK.smooth}`,
          }}
        >
          {groups.map((group, gIdx) => {
            const isDraggedGroup = !!(group.header && dragId === group.header.id);
            const thumbW = group.header ? innerThumbW : outerThumbW;
            const thumbH = group.header ? innerThumbH : outerThumbH;
            const thumbScale = thumbW / slideW;

            return (
              <div key={group.header?.id || `g${gIdx}`} style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

                {/* Section header */}
                {group.header && (() => {
                  const sec = group.header;
                  return (
                    <div style={{ opacity: isDraggedGroup ? 0.3 : 1 }}>
                      {dropLine(sec.id, 'before')}
                      <div
                        id={`thumb-${sec.id}`}
                        draggable
                        onDragStart={e => handleDragStart(e, sec.id)}
                        onDragOver={e => handleDragOver(e, sec.id)}
                        onDrop={e => handleDrop(e, sec.id)}
                        onDragEnd={handleDragEnd}
                        onMouseDown={e => e.stopPropagation()}
                        style={{ width: outerThumbW, flexShrink: 0, cursor: 'grab', marginTop: gIdx > 0 ? 6 : 0 }}
                        onContextMenu={onDeleteSection ? e => {
                          e.preventDefault();
                          setCtxMenu({ sectionId: sec.id, sectionType: 'section', x: e.clientX, y: e.clientY });
                        } : undefined}
                      >
                        {renamingId === sec.id ? (
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={e => setRenameValue(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={e => {
                              if (e.key === 'Enter')  { e.preventDefault(); commitRename(); }
                              if (e.key === 'Escape') { e.preventDefault(); cancelRename(); }
                            }}
                            style={{
                              width: '100%', boxSizing: 'border-box',
                              background: t.surface2, border: `1px solid ${t.accent}`,
                              borderRadius: t.r.sm, fontSize: 8, fontWeight: 700,
                              color: t.text, padding: '2px 4px',
                              fontFamily: t.font, outline: 'none',
                              textTransform: 'uppercase', letterSpacing: '0.04em',
                            }}
                          />
                        ) : (
                          <div
                            onDoubleClick={() => startRename(sec)}
                            style={{
                              fontSize: 8, fontWeight: 700, color: t.textMuted,
                              textTransform: 'uppercase', letterSpacing: '0.04em',
                              cursor: 'grab', padding: '3px 2px',
                              borderTop: `1px solid ${t.border}`,
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}
                          >
                            {sec.name}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Slides (in bracket if grouped) */}
                {group.slides.length > 0 && (
                  <div style={{
                    ...(group.header ? {
                      marginLeft: 3,
                      borderLeft:   `2px solid ${t.accentAlpha40}`,
                      borderTop:    `2px solid ${t.accentAlpha40}`,
                      borderBottom: `2px solid ${t.accentAlpha40}`,
                      borderRadius: '3px 0 0 3px',
                      paddingLeft: 4,
                      paddingTop:  4,
                      paddingBottom: 4,
                    } : {}),
                    display: 'flex', flexDirection: 'column', gap: 4,
                    opacity: isDraggedGroup ? 0.3 : 1,
                  }}>
                    {group.slides.map(({ sec, idx }) => {
                      const isActive   = sec.id === activeSectionId;
                      const isSelected = selectedSectionIds?.includes(sec.id);
                      const isPending  = rubberHitIds.includes(sec.id);
                      const isDragging = dragId === sec.id;
                      const slideNum   = sections.slice(0, idx + 1).filter(s => s.type !== 'section').length;
                      const hasThumbnail = !!sec.slide_html;

                      const ringBorder = isActive   ? `2px solid ${t.accent}` :
                                         isPending  ? `1.5px solid ${t.accent}` :
                                         isSelected ? `1.5px dashed ${t.accent}` :
                                         hasThumbnail ? `1px solid ${t.border}` :
                                                        `1px dashed ${t.border}`;

                      return (
                        <div key={sec.id} style={{ opacity: isDragging ? 0.3 : 1 }}>
                          {dropLine(sec.id, 'before')}
                          <button
                            id={`thumb-${sec.id}`}
                            draggable
                            onDragStart={e => handleDragStart(e, sec.id)}
                            onDragOver={e => handleDragOver(e, sec.id)}
                            onDrop={e => handleDrop(e, sec.id)}
                            onDragEnd={handleDragEnd}
                            onClick={e => handleThumbClick(e, sec, idx)}
                            onContextMenu={onDeleteSection ? e => {
                              e.preventDefault();
                              setCtxMenu({ sectionId: sec.id, sectionType: sec.type, x: e.clientX, y: e.clientY });
                            } : undefined}
                            title={sec.name}
                            style={{
                              width: '100%', height: thumbH, flexShrink: 0,
                              background: hasThumbnail ? 'transparent' : 'white',
                              border: ringBorder,
                              borderRadius: t.r.md, cursor: 'grab',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              position: 'relative', padding: 0, overflow: 'hidden',
                              boxShadow: isActive ? `0 0 0 1px ${t.accentAlpha40}` : 'none',
                              transition: `box-shadow 150ms, border-color 150ms, transform 200ms ${EK.spring}`,
                              transform: isActive ? 'scale(1.04)' : 'scale(1)',
                            }}
                          >
                            {hasThumbnail ? (
                              <>
                                {/* Thumbnail iframe */}
                                <iframe
                                  key={`${sec.id}-${sec.slide_html.length}`}
                                  sandbox=""
                                  srcDoc={adaptiveHtml(sec.slide_html)}
                                  style={{
                                    position: 'absolute',
                                    top: 0, left: 0,
                                    width: slideW, height: slideH,
                                    border: 'none',
                                    transform: `scale(${thumbScale})`,
                                    transformOrigin: 'top left',
                                    pointerEvents: 'none',
                                    display: 'block',
                                  }}
                                  title=""
                                />
                                {/* Selection/active tint overlay */}
                                {(isActive || isSelected || isPending) && (
                                  <div style={{
                                    position: 'absolute', inset: 0,
                                    background: isActive || isPending ? t.accentAlpha20 : t.accentAlpha10,
                                    pointerEvents: 'none',
                                  }} />
                                )}
                                {/* Slide number badge */}
                                <span style={{
                                  position: 'absolute', bottom: 2, right: 3,
                                  fontSize: 8, fontWeight: 700, lineHeight: 1,
                                  color: 'rgba(255,255,255,0.9)',
                                  textShadow: '0 1px 3px rgba(0,0,0,0.8)',
                                  pointerEvents: 'none',
                                }}>
                                  {sec._filled ? '✓' : slideNum}
                                </span>
                              </>
                            ) : (
                              /* Empty slide — white with number */
                              <span style={{
                                fontSize: 10, fontWeight: 600,
                                color: (isActive || isSelected) ? t.accent : t.textMuted,
                                pointerEvents: 'none',
                              }}>
                                {slideNum}
                              </span>
                            )}
                            {/* _filled green border overlay */}
                            {sec._filled && (
                              <span style={{
                                position: 'absolute', inset: 0, borderRadius: t.r.md,
                                border: '1.5px solid #2d5a2d', pointerEvents: 'none',
                              }} />
                            )}
                          </button>
                          {dropLine(sec.id, 'after')}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* "+" add button */}
          {(onAddSlide || onAddSection) && (
            <button
              onPointerDown={e => e.stopPropagation()}
              onClick={e => {
                e.stopPropagation();
                if (onAddSlide && !onAddSection) { onAddSlide(); return; }
                if (!onAddSlide && onAddSection) { onAddSection(); return; }
                const rect = e.currentTarget.getBoundingClientRect();
                setAddMenuPos({ x: rect.right + 6, y: rect.top });
              }}
              title="Додати"
              style={{
                width: outerThumbW, height: 26, flexShrink: 0,
                background: 'transparent', border: `1px dashed ${t.border}`,
                borderRadius: t.r.md, cursor: 'pointer',
                color: t.textMuted, fontSize: 18,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: `border-color 150ms, color 150ms, transform 200ms ${EK.spring}`, marginTop: 2,
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = t.accent; e.currentTarget.style.color = t.accent; e.currentTarget.style.transform = 'scale(1.06)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = t.border; e.currentTarget.style.color = t.textMuted; e.currentTarget.style.transform = 'scale(1)'; }}
            >
              +
            </button>
          )}
        </div>

        {/* Resize handle: filmstrip ↔ chat */}
        <ResizeHandle onMouseDown={e => startResize(e, 'film')} active={resizing === 'film'} />

        {/* ── Chat panel ── */}
        <div
          ref={rightPanelRef}
          style={{
            width: chatW, flexShrink: 0,
            background: t.bg,
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            transition: chatSnap ? 'none' : `width 180ms ${EK.smooth}`,
          }}
        >
          {rightPanel}
        </div>

        {/* Resize handle: chat ↔ canvas */}
        <ResizeHandle onMouseDown={e => startResize(e, 'chat')} active={resizing === 'chat'} />

        {/* ── Canvas ── */}
        <div style={{
          flex: 1, background: t.surface3,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 32, overflow: 'hidden',
        }}>
          <div style={{
            width: scale * slideW, height: scale * slideH,
            flexShrink: 0, position: 'relative',
            background: renderedHtml ? '#090910' : 'white',
            borderRadius: t.r.xl,
            overflow: 'hidden',
            boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
            transition: `width 350ms ${EK.spring}, height 350ms ${EK.spring}`,
          }}>
            {renderedHtml ? (
              <iframe
                sandbox=""
                srcDoc={renderedHtml}
                style={{
                  position: 'absolute', top: 0, left: 0,
                  width: slideW, height: slideH,
                  border: 'none', display: 'block',
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                  transition: animating ? `transform 350ms ${EK.spring}` : 'none',
                }}
                title="Slide preview"
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <p style={{ fontSize: 13, color: '#bbb' }}>← Опиши слайд у чаті</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Rubber-band rect */}
      {rubberRect && (
        <div style={{
          position: 'fixed',
          left: rubberRect.left, top: rubberRect.top,
          width: Math.max(rubberRect.width, 2), height: Math.max(rubberRect.height, 2),
          background: t.accentAlpha10,
          border: `1px solid ${t.accentAlpha40}`,
          pointerEvents: 'none', zIndex: 9999,
        }} />
      )}

      {/* Add menu */}
      {addMenuPos && (
        <div
          onPointerDown={e => e.stopPropagation()}
          style={{
            position: 'fixed', left: addMenuPos.x, top: addMenuPos.y,
            zIndex: 600,
            background: t.surface1, border: `1px solid ${t.border}`,
            borderRadius: t.r.lg, padding: 4, minWidth: 140,
            boxShadow: '0 8px 24px rgba(0,0,0,0.3)', fontFamily: t.font,
            animation: `ekMenuIn 180ms ${EK.spring} both`,
          }}
        >
          {onAddSlide   && <CtxMenuItem label="Slide"   onClick={() => { onAddSlide();   setAddMenuPos(null); }} />}
          {onAddSection && <CtxMenuItem label="Section" onClick={() => { onAddSection(); setAddMenuPos(null); }} />}
        </div>
      )}

      {/* Context menu */}
      {ctxMenu && (
        <div
          onPointerDown={e => e.stopPropagation()}
          style={{
            position: 'fixed', left: ctxMenu.x, top: ctxMenu.y,
            zIndex: 600,
            background: t.surface1, border: `1px solid ${t.border}`,
            borderRadius: t.r.lg, padding: 4, minWidth: 160,
            boxShadow: '0 8px 24px rgba(0,0,0,0.3)', fontFamily: t.font,
            animation: `ekMenuIn 180ms ${EK.spring} both`,
          }}
        >
          {ctxMenu.sectionType === 'section' ? (
            <>
              <CtxMenuItem label="Rename" onClick={() => {
                const sec = sections.find(s => s.id === ctxMenu.sectionId);
                if (sec) startRename(sec);
                setCtxMenu(null);
              }} />
              <CtxMenuItem label="Delete" danger onClick={() => { onDeleteSection?.(ctxMenu.sectionId); setCtxMenu(null); }} />
            </>
          ) : (
            <>
              {onWrapInSection && (
                <CtxMenuItem label="Wrap in section" onClick={() => {
                  const wrapIds = selectedSectionIds?.includes(ctxMenu.sectionId)
                    ? selectedSectionIds.filter(id => sections.find(s => s.id === id)?.type !== 'section')
                    : [ctxMenu.sectionId];
                  onWrapInSection(wrapIds);
                  setCtxMenu(null);
                }} />
              )}
              <CtxMenuItem label="Delete" danger onClick={() => { onDeleteSection?.(ctxMenu.sectionId); setCtxMenu(null); }} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CtxMenuItem({ label, danger, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'block', width: '100%', padding: '7px 12px',
        background: hov ? t.surface2 : 'none',
        border: 'none', borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 13,
        color: danger ? (hov ? '#ef4444' : '#f87171') : (hov ? t.text : t.textSub),
        fontFamily: t.font, textAlign: 'left',
        transition: `background 120ms ${EK.smooth}, color 120ms`,
      }}
    >{label}</button>
  );
}

/** Topbar menu button — accepts aspect ratio options when provided. */
export function EditorMenuButton({ backUrl, aspectRatio, onAspectRatioChange }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '5px 10px',
          background: open ? t.surface3 : t.surface2,
          border: `1px solid ${t.border}`,
          borderRadius: t.r.md,
          cursor: 'pointer', fontFamily: t.font,
          fontSize: 12, fontWeight: 500, color: t.textSub,
          transition: t.trans,
        }}
      >
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" style={{ flexShrink: 0 }}>
          <path d="M1 1h12M1 5h12M1 9h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        Menu
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.xl, padding: 4,
          transformOrigin: 'top left',
          animation: `ekMenuIn 200ms ${EK.spring} both`,
          minWidth: 180, zIndex: 200,
          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
        }}>
          <MenuDropdownItem label="← Back to project" onClick={() => { navigate(backUrl); setOpen(false); }} />

          {onAspectRatioChange && (
            <>
              <div style={{ height: 1, background: t.border, margin: '4px 4px' }} />
              <div style={{
                padding: '4px 10px 3px',
                fontSize: 10, fontWeight: 600, color: t.textMuted,
                textTransform: 'uppercase', letterSpacing: '0.05em',
              }}>
                Aspect ratio
              </div>
              {['16:9', '4:3'].map(r => (
                <MenuDropdownItem
                  key={r}
                  label={r}
                  active={aspectRatio === r}
                  onClick={() => { onAspectRatioChange(r); setOpen(false); }}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ResizeHandle({ onMouseDown, active }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onMouseDown={onMouseDown}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        width: 5, flexShrink: 0, cursor: 'col-resize',
        position: 'relative', zIndex: 10,
      }}
    >
      <div style={{
        position: 'absolute', top: 0, bottom: 0, right: 0,
        width: (active || hov) ? 2 : 1,
        background: (active || hov) ? t.accent : t.border,
        opacity: (active || hov) ? 0.7 : 1,
        transition: `background 150ms ${EK.smooth}, opacity 150ms, width 150ms`,
      }} />
    </div>
  );
}

function MenuDropdownItem({ label, onClick, active }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        width: '100%', padding: '8px 12px',
        background: hov ? t.surface2 : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font,
        fontSize: 13, color: hov ? t.text : t.textSub,
        textAlign: 'left',
        transition: `background 120ms ${EK.smooth}, color 120ms`,
      }}
    >
      {label}
      {active && (
        <span style={{ fontSize: 10, color: t.accent, fontWeight: 700 }}>✓</span>
      )}
    </button>
  );
}
