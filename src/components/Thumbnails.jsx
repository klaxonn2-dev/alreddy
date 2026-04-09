import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { t } from '../tokens';

// Layout: sidebar 200px, padding 8px each side → 184px usable
// NUM_W (18) + TILE_GAP (6) + TILE_W (160) = 184 ✓
const TILE_W    = 160;
const TILE_H    = Math.round(TILE_W * 810 / 1440); // 90
const SCALE     = TILE_W / 1440;
const NUM_W     = 18;
const TILE_GAP  = 6;
const TILE_STEP = TILE_H + 8; // 98 — vertical distance between tile top edges

const SCROLL_ZONE  = 64;
const SCROLL_SPEED = 10;

const KEYFRAMES = `
  @keyframes shimmer {
    0%   { transform: translateX(-100%) }
    100% { transform: translateX(200%) }
  }
  @keyframes tile-land {
    0%   { box-shadow: 0 0 0 3px ${t.surface1}, 0 0 0 5px ${t.accent}; }
    70%  { box-shadow: 0 0 0 3px ${t.surface1}, 0 0 0 5px ${t.accent}60; }
    100% { box-shadow: none; }
  }
`;

export default function Thumbnails({ slug, slideCount, activeSlide, isPresenter, onSelect, onReorder }) {
  const [order,      setOrder]      = useState(() => Array.from({ length: slideCount }, (_, i) => i));
  const [dragging,   setDragging]   = useState(null);
  const [dragOver,   setDragOver]   = useState(null);
  const [justLanded, setJustLanded] = useState(null);

  const scrollRef     = useRef(null);
  const rafRef        = useRef(null);
  const scrollDirRef  = useRef(0);
  const lastCursorRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  // Auto-scroll to keep active tile visible (skip during drag)
  useEffect(() => {
    if (dragging !== null) return;
    const el = scrollRef.current;
    if (!el) return;
    // Active tile is found by its current position (data-drag-pos), not origIdx
    const tile = el.querySelector(`[data-drag-pos="${activeSlide}"]`);
    if (tile) tile.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeSlide, dragging]);

  // Virtual order: what the list would look like if dropped right now.
  // Used to compute translateY offsets for animated tile shifting.
  const virtualOrder = useMemo(() => {
    if (dragging === null || dragOver === null || dragging === dragOver) return null;
    const next = [...order];
    const [moved] = next.splice(dragging, 1);
    const insertAt = dragging < dragOver ? dragOver - 1 : dragOver;
    next.splice(insertAt, 0, moved);
    return next;
  }, [dragging, dragOver, order]);

  // ── Auto-scroll loop ──────────────────────────────────────────
  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    cancelAnimationFrame(rafRef.current);
  }, []);

  const doAutoScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || scrollDirRef.current === 0) return;
    el.scrollTop += scrollDirRef.current * SCROLL_SPEED;
    // Re-detect target by visual position after scroll
    const under = document.elementFromPoint(lastCursorRef.current.x, lastCursorRef.current.y);
    const tile  = under?.closest('[data-drag-pos]');
    if (tile) {
      const pos = parseInt(tile.dataset.dragPos, 10);
      if (!isNaN(pos)) setDragOver(pos);
    }
    rafRef.current = requestAnimationFrame(doAutoScroll);
  }, []);

  const updateAutoScroll = useCallback((clientY) => {
    const el = scrollRef.current;
    if (!el) return;
    const { top, bottom } = el.getBoundingClientRect();
    let dir = 0;
    if (clientY < top + SCROLL_ZONE && el.scrollTop > 0) dir = -1;
    else if (clientY > bottom - SCROLL_ZONE && el.scrollTop < el.scrollHeight - el.clientHeight) dir = 1;
    if (dir !== scrollDirRef.current) {
      scrollDirRef.current = dir;
      cancelAnimationFrame(rafRef.current);
      if (dir !== 0) rafRef.current = requestAnimationFrame(doAutoScroll);
    }
  }, [doAutoScroll]);

  const handleSidebarDragLeave = useCallback((e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) stopAutoScroll();
  }, [stopAutoScroll]);

  // ── Drag handlers ─────────────────────────────────────────────
  const handleDragStart = useCallback((pos) => {
    setDragging(pos);
    setDragOver(pos);
    setJustLanded(null);
  }, []);

  // ALL dragover detection goes through the container using elementFromPoint.
  // This correctly handles CSS-transformed tiles (visual ≠ layout position).
  const handleContainerDragOver = useCallback((e) => {
    if (dragging === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    lastCursorRef.current = { x: e.clientX, y: e.clientY };
    updateAutoScroll(e.clientY);
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const tile  = under?.closest('[data-drag-pos]');
    if (tile) {
      const pos = parseInt(tile.dataset.dragPos, 10);
      if (!isNaN(pos)) setDragOver(pos);
    }
  }, [dragging, updateAutoScroll]);

  const handleDragEnd = useCallback(() => {
    stopAutoScroll();
    setDragging(null);
    setDragOver(null);
  }, [stopAutoScroll]);

  // Drop is handled by the container using the current dragOver state
  const handleContainerDrop = useCallback((e) => {
    e.preventDefault();
    stopAutoScroll();
    if (dragging === null) return;
    const dropPos = dragOver;
    if (dropPos === null || dropPos === dragging) {
      setDragging(null);
      setDragOver(null);
      return;
    }
    const next = [...order];
    const [moved] = next.splice(dragging, 1);
    const insertAt = dragging < dropPos ? dropPos - 1 : dropPos;
    next.splice(insertAt, 0, moved);
    setOrder(next);
    setDragging(null);
    setDragOver(null);
    onReorder?.(next);
    setJustLanded(insertAt);
    setTimeout(() => setJustLanded(null), 500);
  }, [dragging, dragOver, order, onReorder, stopAutoScroll]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return (
    <div
      onDragLeave={handleSidebarDragLeave}
      style={{
        width: 200,
        background: t.surface1,
        borderRight: `1px solid ${t.border}`,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <style>{KEYFRAMES}</style>

      {/* Header */}
      <div style={{
        padding: '12px 12px 10px',
        borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', fontFamily: t.font }}>
          Slides
        </span>
        <span style={{ fontSize: 11, color: t.textMuted, fontFamily: t.font, fontVariantNumeric: 'tabular-nums' }}>
          {slideCount}
        </span>
      </div>

      {/* Scrollable tile list — all drag events handled here */}
      <div
        ref={scrollRef}
        onDragOver={handleContainerDragOver}
        onDrop={handleContainerDrop}
        style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '10px 8px', display: 'flex', flexDirection: 'column' }}
      >
        {order.map((origIdx, pos) => {
          const deltaY = (dragging === pos || !virtualOrder)
            ? 0
            : (virtualOrder.indexOf(origIdx) - pos) * TILE_STEP;

          return (
            <Tile
              key={origIdx}
              slug={slug}
              origIdx={origIdx}
              pos={pos}
              active={pos === activeSlide}
              isSource={dragging === pos}
              justLanded={justLanded === pos}
              deltaY={deltaY}
              onClick={() => onSelect(pos)}
              onDragStart={() => handleDragStart(pos)}
              onDragEnd={handleDragEnd}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── Individual tile ───────────────────────────────────────────
function Tile({ slug, origIdx, pos, active, isSource, justLanded, deltaY,
                onClick, onDragStart, onDragEnd }) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [loaded,     setLoaded]     = useState(false);
  const [hovered,    setHovered]    = useState(false);
  const rootRef  = useRef(null);
  const thumbRef = useRef(null);

  // Lazy-load via IntersectionObserver
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShouldLoad(true); io.disconnect(); } },
      { rootMargin: '400px' }
    );
    if (rootRef.current) io.observe(rootRef.current);
    return () => io.disconnect();
  }, []);

  // Custom drag ghost: elevated, slightly rotated thumbnail card
  const handleDragStartInternal = useCallback((e) => {
    e.dataTransfer.effectAllowed = 'move';
    if (thumbRef.current) {
      const ghost = thumbRef.current.cloneNode(true);
      ghost.querySelectorAll('iframe').forEach(iframe => {
        const ph = document.createElement('div');
        ph.style.cssText = `width:100%;height:100%;background:${t.surface3};border-radius:5px;`;
        iframe.parentNode.replaceChild(ph, iframe);
      });
      Object.assign(ghost.style, {
        position:     'fixed',
        top:          '-9999px',
        left:         '-9999px',
        width:        `${TILE_W}px`,
        margin:       '0',
        borderRadius: '8px',
        transform:    'rotate(2.5deg) scale(1.06)',
        boxShadow:    `0 24px 48px rgba(0,0,0,0.85), 0 0 0 1.5px ${t.accent}`,
        opacity:      '0.95',
        pointerEvents: 'none',
      });
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, TILE_W / 2, TILE_H / 2);
      setTimeout(() => { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 0);
    }
    onDragStart();
  }, [onDragStart]);

  // Active: thin border + outer ring separated by a gap (surface1 color matches bg)
  // gap shadow uses t.surface1, outer ring uses t.accent
  const boxShadow = justLanded
    ? undefined // handled by animation
    : active
      ? `0 0 0 3px ${t.surface1}, 0 0 0 5px ${t.accent}`
      : 'none';

  const border = `1px solid ${active ? t.accent : hovered ? t.borderHover : t.border}`;

  return (
    <div
      ref={rootRef}
      data-drag-pos={pos}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display:      'flex',
        alignItems:   'center',
        gap:          TILE_GAP,
        marginBottom: 8,
        opacity:      isSource ? 0 : 1,
        transform:    `translateY(${deltaY}px)`,
        transition:   'opacity 160ms ease, transform 220ms cubic-bezier(0.32,0.72,0,1)',
        userSelect:   'none',
        flexShrink:   0,
        willChange:   'transform',
        cursor:       'default',
      }}
    >
      {/* Slide number — position-based, not tied to original index */}
      <div style={{
        width:              NUM_W,
        flexShrink:         0,
        textAlign:          'right',
        fontSize:           10,
        fontWeight:         active ? 600 : 400,
        color:              active ? t.accent : t.textMuted,
        fontVariantNumeric: 'tabular-nums',
        fontFamily:         t.font,
        lineHeight:         1,
        transition:         'color 140ms ease',
        pointerEvents:      'none',
      }}>
        {String(pos + 1).padStart(2, '0')}
      </div>

      {/* Thumbnail — only this div is draggable */}
      <div
        draggable
        onDragStart={handleDragStartInternal}
        onDragEnd={onDragEnd}
        style={{ flexShrink: 0, cursor: isSource ? 'grabbing' : 'default' }}
      >
        <div
          ref={thumbRef}
          style={{
            width:        TILE_W,
            height:       TILE_H,
            borderRadius: 6,
            overflow:     'hidden',
            border,
            background:   t.surface3,
            position:     'relative',
            transition:   'border-color 140ms ease, box-shadow 180ms ease',
            boxShadow,
            animation:    justLanded ? 'tile-land 500ms ease forwards' : 'none',
          }}
        >
          {shouldLoad && (
            <iframe
              src={`/decks/${slug}.html?embed#${origIdx + 1}`}
              onLoad={() => setLoaded(true)}
              style={{
                width: 1440, height: 810,
                transform: `scale(${SCALE})`,
                transformOrigin: 'top left',
                border: 'none',
                pointerEvents: 'none',
                display: 'block',
                opacity: loaded ? 1 : 0,
                transition: 'opacity 300ms',
              }}
              tabIndex={-1}
              title={`Slide ${origIdx + 1}`}
            />
          )}

          {/* Shimmer skeleton */}
          {(!shouldLoad || !loaded) && (
            <div style={{ position: 'absolute', inset: 0, background: t.surface2, overflow: 'hidden' }}>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.04),transparent)',
                animation: `shimmer 1.6s ${pos * 0.05}s ease-in-out infinite`,
              }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
