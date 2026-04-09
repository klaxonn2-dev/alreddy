import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../tokens';

const iframeLoadedCache = new Set();

const TILE_W    = 200;
const TILE_H    = Math.round(TILE_W * 810 / 1440); // 113
const SCALE     = TILE_W / 1440;
const NUM_W     = 22;
const TILE_GAP  = 8;
const TILE_STEP = TILE_H + 10; // 123
const PAD_TOP   = 12;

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

export default function Thumbnails({ slug, slideCount, activeSlide, onSelect, onReorder }) {
  const [order,        setOrder]        = useState(() => Array.from({ length: slideCount }, (_, i) => i));
  const [dragging,     setDragging]     = useState(null);
  const [dragOver,     setDragOver]     = useState(null);
  const [dragXY,       setDragXY]       = useState({ x: 0, y: 0 });
  const [justLanded,   setJustLanded]   = useState(null);
  const [noTransition, setNoTransition] = useState(false);

  const scrollRef       = useRef(null);
  const rafRef          = useRef(null);
  const scrollDirRef    = useRef(0);
  // Always-fresh refs so event handlers see current values without stale closures
  const dragOverRef     = useRef(null);
  const orderRef        = useRef(order);
  const activeSlideRef  = useRef(activeSlide);
  const onReorderRef    = useRef(onReorder);
  useEffect(() => { orderRef.current = order; });
  useEffect(() => { activeSlideRef.current = activeSlide; });
  useEffect(() => { onReorderRef.current = onReorder; });

  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  useEffect(() => {
    if (dragging !== null) return;
    const el = scrollRef.current;
    if (!el) return;
    const tile = el.querySelector(`[data-drag-pos="${activeSlide}"]`);
    if (tile) tile.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeSlide, dragging]);

  const virtualOrder = useMemo(() => {
    if (dragging === null || dragOver === null || dragging === dragOver) return null;
    const next = [...order];
    const [moved] = next.splice(dragging, 1);
    next.splice(dragging < dragOver ? dragOver - 1 : dragOver, 0, moved);
    return next;
  }, [dragging, dragOver, order]);

  const posFromCursorY = useCallback((clientY) => {
    const el = scrollRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const relY = clientY - rect.top + el.scrollTop - PAD_TOP;
    return Math.max(0, Math.min(order.length, Math.round(relY / TILE_STEP)));
  }, [order.length]);

  // ── Auto-scroll ───────────────────────────────────────────────
  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    cancelAnimationFrame(rafRef.current);
  }, []);

  const doAutoScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || scrollDirRef.current === 0) return;
    el.scrollTop += scrollDirRef.current * SCROLL_SPEED;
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

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // ── Pointer drag (replaces HTML5 drag API) ────────────────────
  const pendingDrag = useRef(null); // { pos, startX, startY } before threshold

  const handleTilePointerDown = useCallback((pos, e) => {
    if (e.button !== 0) return;
    pendingDrag.current = { pos, startX: e.clientX, startY: e.clientY };
  }, []);

  const DRAG_THRESHOLD = 6; // px before drag activates

  useEffect(() => {
    if (dragging === null) {
      // Handle pre-drag threshold tracking
      const onPreMove = (e) => {
        const p = pendingDrag.current;
        if (!p) return;
        const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
        if (dist >= DRAG_THRESHOLD) {
          pendingDrag.current = null;
          setDragging(p.pos);
          setDragOver(p.pos);
          dragOverRef.current = p.pos;
          setDragXY({ x: e.clientX, y: e.clientY });
          setJustLanded(null);
        }
      };
      const onPreUp = () => { pendingDrag.current = null; };
      window.addEventListener('pointermove', onPreMove);
      window.addEventListener('pointerup',   onPreUp);
      return () => {
        window.removeEventListener('pointermove', onPreMove);
        window.removeEventListener('pointerup',   onPreUp);
      };
    }

    const onMove = (e) => {
      setDragXY({ x: e.clientX, y: e.clientY });
      const pos = posFromCursorY(e.clientY);
      if (pos !== null) {
        dragOverRef.current = pos;
        setDragOver(pos);
      }
      updateAutoScroll(e.clientY);
    };

    const onUp = () => {
      stopAutoScroll();
      const dropPos  = dragOverRef.current;
      const srcPos   = dragging; // captured at effect registration, correct
      if (dropPos !== null && dropPos !== srcPos) {
        const currentOrder  = orderRef.current;
        const next          = [...currentOrder];
        const [moved]       = next.splice(srcPos, 1);
        next.splice(srcPos < dropPos ? dropPos - 1 : dropPos, 0, moved);

        setNoTransition(true);
        requestAnimationFrame(() => requestAnimationFrame(() => setNoTransition(false)));
        setOrder(next);

        const newActivePos = next.indexOf(currentOrder[activeSlideRef.current]);
        onReorderRef.current?.(next, newActivePos >= 0 ? newActivePos : activeSlideRef.current);

        const insertAt = srcPos < dropPos ? dropPos - 1 : dropPos;
        setJustLanded(insertAt);
        setTimeout(() => setJustLanded(null), 500);
      }
      setDragging(null);
      setDragOver(null);
      dragOverRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup',   onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup',   onUp);
    };
  }, [dragging, posFromCursorY, updateAutoScroll, stopAutoScroll]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Keyboard ──────────────────────────────────────────────────
  const handleKeyDown = useCallback((e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (e.key === 'ArrowUp')   onSelect(Math.max(activeSlide - 1, 0));
    if (e.key === 'ArrowDown') onSelect(Math.min(activeSlide + 1, slideCount - 1));
  }, [activeSlide, slideCount, onSelect]);

  return (
    <div
      style={{ width: 252, background: t.surface1, borderRight: `1px solid ${t.border}`, flexShrink: 0, display: 'flex', flexDirection: 'column' }}
    >
      <style>{KEYFRAMES}</style>

      {/* Header */}
      <div style={{
        padding: '14px 14px 12px', borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: t.font }}>
          Slides
        </span>
        <span style={{ fontSize: 12, color: t.textMuted, fontFamily: t.font, fontVariantNumeric: 'tabular-nums' }}>
          {slideCount}
        </span>
      </div>

      {/* Scroll container */}
      <div
        ref={scrollRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px 10px', outline: 'none' }}
      >
        <div style={{ display: 'flex', gap: TILE_GAP }}>

          {/* Static numbers column */}
          <div style={{ width: NUM_W, flexShrink: 0 }}>
            {order.map((_, i) => (
              <div key={i} style={{
                height: TILE_H, marginBottom: 8, paddingTop: 6,
                textAlign: 'right', fontSize: 12, fontWeight: 400,
                color: t.textMuted, fontVariantNumeric: 'tabular-nums',
                fontFamily: t.font, userSelect: 'none', pointerEvents: 'none',
              }}>
                {String(i + 1).padStart(2, '0')}
              </div>
            ))}
          </div>

          {/* Tiles column */}
          <div style={{ flex: 1 }}>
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
                  noTransition={noTransition}
                  onMouseDown={() => { if (pos !== activeSlide) onSelect(pos); }}
                  onPointerDown={(e) => handleTilePointerDown(pos, e)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating drag preview */}
      {dragging !== null && createPortal(
        <div style={{
          position:      'fixed',
          left:          dragXY.x - TILE_W / 2,
          top:           dragXY.y - TILE_H / 2,
          width:         TILE_W,
          height:        TILE_H,
          borderRadius:  8,
          overflow:      'hidden',
          pointerEvents: 'none',
          zIndex:        9999,
          boxShadow:     `0 16px 40px rgba(0,0,0,0.7), 0 0 0 1.5px ${t.accent}`,
          border:        `1px solid ${t.accent}`,
        }}>
          <iframe
            src={`/decks/${slug}.html?embed#${order[dragging] + 1}`}
            style={{
              width: 1440, height: 810,
              transform: `scale(${SCALE})`,
              transformOrigin: 'top left',
              border: 'none', pointerEvents: 'none', display: 'block',
            }}
            tabIndex={-1}
          />
        </div>,
        document.body
      )}
    </div>
  );
}

// ── Individual tile ───────────────────────────────────────────
function Tile({ slug, origIdx, pos, active, isSource, justLanded, deltaY, noTransition,
                onMouseDown, onPointerDown }) {
  const cacheKey = `${slug}-${origIdx}`;
  const [shouldLoad, setShouldLoad] = useState(() => iframeLoadedCache.has(cacheKey));
  const [loaded,     setLoaded]     = useState(() => iframeLoadedCache.has(cacheKey));
  const [hovered,    setHovered]    = useState(false);
  const rootRef  = useRef(null);

  useEffect(() => {
    if (shouldLoad) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShouldLoad(true); io.disconnect(); } },
      { rootMargin: '400px' }
    );
    if (rootRef.current) io.observe(rootRef.current);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const showLandAnim = justLanded && !active;
  const boxShadow    = showLandAnim ? undefined : active ? `0 0 0 3px ${t.surface1}, 0 0 0 5px ${t.accent}` : 'none';
  const borderColor  = active ? 'transparent' : hovered ? t.borderHover : t.border;

  return (
    <div
      ref={rootRef}
      data-drag-pos={pos}
      onMouseDown={onMouseDown}
      onPointerDown={onPointerDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        marginBottom: 8,
        opacity:      isSource ? 0 : 1,
        transform:    `translateY(${deltaY}px)`,
        transition:   noTransition ? 'opacity 100ms ease' : 'opacity 100ms ease, transform 150ms ease-out',
        userSelect:   'none',
        flexShrink:   0,
        willChange:   deltaY !== 0 ? 'transform' : 'auto',
        cursor:       'default',
      }}
    >
      {/* Outer: border + shadow, no overflow:hidden */}
      <div style={{
        width:        TILE_W,
        height:       TILE_H,
        borderRadius: 6,
        border:       `1px solid ${borderColor}`,
        background:   t.surface3,
        position:     'relative',
        transition:   'border-color 140ms ease, box-shadow 180ms ease',
        boxShadow,
        animation:    showLandAnim ? 'tile-land 500ms ease forwards' : 'none',
      }}>
        {/* Inner: clips iframe */}
        <div style={{ position: 'absolute', inset: 0, borderRadius: 5, overflow: 'hidden' }}>
          {shouldLoad && (
            <iframe
              src={`/decks/${slug}.html?embed#${origIdx + 1}`}
              onLoad={() => { iframeLoadedCache.add(cacheKey); setLoaded(true); }}
              style={{
                width: 1440, height: 810,
                transform: `scale(${SCALE})`,
                transformOrigin: 'top left',
                border: 'none', pointerEvents: 'none', display: 'block',
                opacity: loaded ? 1 : 0, transition: 'opacity 300ms',
              }}
              tabIndex={-1}
              title={`Slide ${origIdx + 1}`}
            />
          )}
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
