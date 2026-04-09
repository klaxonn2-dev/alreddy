import { useState, useRef, useCallback, useEffect } from 'react';
import { t } from '../tokens';

const TILE_W       = 180;
const TILE_H       = Math.round(TILE_W * 810 / 1440); // 101
const SCALE        = TILE_W / 1440;
const SCROLL_ZONE  = 64;
const SCROLL_SPEED = 10;

const KEYFRAMES = `
  @keyframes shimmer {
    0%   { transform: translateX(-100%) }
    100% { transform: translateX(200%) }
  }
  @keyframes drop-line-in {
    from { transform: scaleX(0.15); opacity: 0; }
    to   { transform: scaleX(1);   opacity: 1; }
  }
  @keyframes drop-line-glow {
    0%, 100% { box-shadow: 0 0 4px ${t.accent}80; }
    50%       { box-shadow: 0 0 12px ${t.accent}cc; }
  }
  @keyframes tile-land {
    0%   { box-shadow: 0 0 0 2px ${t.accent}; }
    60%  { box-shadow: 0 0 0 2px ${t.accent}60; }
    100% { box-shadow: 0 0 0 0px ${t.accent}00; }
  }
`;

export default function Thumbnails({ slug, slideCount, activeSlide, isPresenter, onSelect, onReorder }) {
  const [order,      setOrder]      = useState(() => Array.from({ length: slideCount }, (_, i) => i));
  const [dragging,   setDragging]   = useState(null); // pos index of source
  const [dragOver,   setDragOver]   = useState(null); // pos index of drop target
  const [justLanded, setJustLanded] = useState(null); // pos index that just received a drop

  const scrollRef     = useRef(null);
  const rafRef        = useRef(null);
  const scrollDirRef  = useRef(0);
  const lastCursorRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  // Auto-scroll thumbnail list to keep the active slide visible
  useEffect(() => {
    if (dragging !== null) return; // don't interrupt active drag
    const el = scrollRef.current;
    if (!el) return;
    const activeTile = el.querySelector(`[data-slide-orig="${activeSlide}"]`);
    if (activeTile) activeTile.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeSlide, dragging]);

  // ── Auto-scroll loop ──────────────────────────────────────────
  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    cancelAnimationFrame(rafRef.current);
  }, []);

  const doAutoScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || scrollDirRef.current === 0) return;
    el.scrollTop += scrollDirRef.current * SCROLL_SPEED;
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

  const handleTileDragOver = useCallback((pos, e) => {
    if (dragging === null) return;
    lastCursorRef.current = { x: e.clientX, y: e.clientY };
    updateAutoScroll(e.clientY);
    setDragOver(pos);
  }, [dragging, updateAutoScroll]);

  const handleContainerDragOver = useCallback((e) => {
    if (dragging === null) return;
    e.preventDefault();
    lastCursorRef.current = { x: e.clientX, y: e.clientY };
    updateAutoScroll(e.clientY);
  }, [dragging, updateAutoScroll]);

  const handleDragEnd = useCallback(() => {
    stopAutoScroll();
    setDragging(null);
    setDragOver(null);
  }, [stopAutoScroll]);

  const handleDrop = useCallback((dropPos) => {
    stopAutoScroll();
    if (dragging === null || dragging === dropPos) {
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
    // Flash the landed tile
    setJustLanded(insertAt);
    setTimeout(() => setJustLanded(null), 500);
  }, [dragging, order, onReorder, stopAutoScroll]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const anyDragging = dragging !== null;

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
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <span style={{
          fontSize: 10, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', fontFamily: t.font,
        }}>
          Slides
        </span>
        <span style={{ fontSize: 11, color: t.textMuted, fontFamily: t.font, fontVariantNumeric: 'tabular-nums' }}>
          {slideCount}
        </span>
      </div>

      {/* Scrollable tile list */}
      <div
        ref={scrollRef}
        onDragOver={handleContainerDragOver}
        style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '10px', display: 'flex', flexDirection: 'column' }}
      >
        {order.map((origIdx, pos) => (
          <Tile
            key={origIdx}
            slug={slug}
            origIdx={origIdx}
            pos={pos}
            active={origIdx === activeSlide}
            dragging={dragging === pos}
            isDragTarget={dragOver === pos && anyDragging && dragging !== pos}
            anyDragging={anyDragging}
            justLanded={justLanded === pos}
            onClick={() => onSelect(origIdx)}
            onDragStart={() => handleDragStart(pos)}
            onDragOver={(e) => handleTileDragOver(pos, e)}
            onDrop={() => handleDrop(pos)}
            onDragEnd={handleDragEnd}
          />
        ))}

        {/* Drop zone at end of list */}
        {anyDragging && dragOver === order.length && <DropLine />}
      </div>
    </div>
  );
}

// ── Drop indicator line ───────────────────────────────────────
function DropLine() {
  return (
    <div style={{
      height: 2,
      borderRadius: 1,
      background: t.accent,
      margin: '0 2px 8px',
      transformOrigin: 'left center',
      animation: 'drop-line-in 140ms cubic-bezier(0.32, 0.72, 0, 1) forwards, drop-line-glow 1.2s ease-in-out infinite',
    }} />
  );
}

// ── Individual tile ───────────────────────────────────────────
function Tile({ slug, origIdx, pos, active, dragging, isDragTarget, anyDragging, justLanded,
                onClick, onDragStart, onDragOver, onDrop, onDragEnd }) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [loaded,     setLoaded]     = useState(false);
  const [hovered,    setHovered]    = useState(false);
  const rootRef = useRef(null);

  // Lazy-load via IntersectionObserver
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShouldLoad(true); io.disconnect(); } },
      { rootMargin: '400px' }
    );
    if (rootRef.current) io.observe(rootRef.current);
    return () => io.disconnect();
  }, []);

  // ── Custom drag ghost ─────────────────────────────────────────
  const handleDragStartInternal = useCallback((e) => {
    e.dataTransfer.effectAllowed = 'move';

    if (rootRef.current) {
      const ghost = rootRef.current.cloneNode(true);

      // Replace iframes with a filled placeholder (cloned iframes are blank)
      ghost.querySelectorAll('iframe').forEach(iframe => {
        const ph = document.createElement('div');
        ph.style.cssText = `width:100%;height:100%;background:${t.surface3};`;
        iframe.parentNode.replaceChild(ph, iframe);
      });

      Object.assign(ghost.style, {
        position:    'fixed',
        top:         '-9999px',
        left:        '-9999px',
        width:       `${TILE_W}px`,
        margin:      '0',
        borderRadius: '8px',
        transform:   'rotate(2.5deg) scale(1.06)',
        boxShadow:   `0 24px 48px rgba(0,0,0,0.85), 0 0 0 1.5px ${t.accent}`,
        opacity:     '0.96',
        pointerEvents: 'none',
        zIndex:      '9999',
      });

      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, TILE_W / 2, TILE_H / 2 + 8);
      setTimeout(() => { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 0);
    }

    onDragStart();
  }, [onDragStart]);

  // ── Derived visual states ─────────────────────────────────────
  const isSource      = dragging;
  const isHoverTarget = hovered && anyDragging && !dragging; // another tile being dragged, hovering this one
  const showHover     = hovered && !anyDragging;             // normal hover (no drag in progress)

  // Tile wrapper transform
  let wrapperTransform = 'translateY(0) scale(1)';
  if (isSource)      wrapperTransform = 'scale(0.92)';
  else if (isDragTarget) wrapperTransform = 'translateY(10px)';
  else if (isHoverTarget) wrapperTransform = 'scale(1.02)';

  // Border color for the thumbnail frame
  const borderColor = isSource
    ? `${t.accent}40`
    : active
      ? t.accent
      : showHover || isHoverTarget
        ? t.borderHover
        : t.border;

  // Border style: dashed when source
  const borderStyle = isSource ? 'dashed' : 'solid';

  // Inner box shadow: glow when active or just landed
  const boxShadow = justLanded
    ? `0 0 0 2px ${t.accent}, 0 0 0 2px ${t.accent}`
    : active
      ? `0 0 0 1px ${t.accent}30`
      : isHoverTarget
        ? `0 0 0 2px ${t.accent}30`
        : 'none';

  const animation = justLanded ? 'tile-land 500ms ease forwards' : 'none';

  return (
    <>
      {isDragTarget && <DropLine />}

      <div
        ref={rootRef}
        data-drag-pos={pos}
        data-slide-orig={origIdx}
        draggable
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDragStart={handleDragStartInternal}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; onDragOver(e); }}
        onDrop={(e) => { e.preventDefault(); onDrop(); }}
        onDragEnd={onDragEnd}
        style={{
          cursor:     isSource ? 'grabbing' : 'default',
          opacity:    isSource ? 0.1 : anyDragging && !isDragTarget ? 0.65 : 1,
          marginBottom: 8,
          transform:  wrapperTransform,
          transition: 'opacity 180ms ease, transform 180ms cubic-bezier(0.32,0.72,0,1)',
          userSelect: 'none',
          flexShrink: 0,
        }}
      >
        {/* Thumbnail frame */}
        <div style={{
          width:        TILE_W,
          height:       TILE_H,
          borderRadius: 6,
          overflow:     'hidden',
          border:       `1.5px ${borderStyle} ${borderColor}`,
          background:   t.surface3,
          position:     'relative',
          transition:   'border-color 140ms ease, box-shadow 180ms ease',
          boxShadow,
          animation,
        }}>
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

        {/* Slide number */}
        <div style={{
          marginTop: 4, paddingLeft: 2,
          fontSize: 10,
          fontWeight: active ? 600 : 400,
          color: active ? t.accent : t.textMuted,
          fontVariantNumeric: 'tabular-nums',
          fontFamily: t.font,
          lineHeight: 1,
          transition: 'color 140ms ease',
        }}>
          {String(origIdx + 1).padStart(2, '0')}
        </div>
      </div>
    </>
  );
}
