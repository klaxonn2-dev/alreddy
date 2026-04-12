import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../tokens';

const TILE_W    = 200;
const TILE_H    = Math.round(TILE_W * 810 / 1440); // 113
const NUM_W     = 22;
const TILE_GAP  = 10;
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
    0%   { box-shadow: 0 0 0 3px ${t.surface1}, 0 0 0 6px ${t.accent}; }
    70%  { box-shadow: 0 0 0 3px ${t.surface1}, 0 0 0 4px var(--accent-alpha-40); }
    100% { box-shadow: none; }
  }
  body.thumbnails-dragging iframe { pointer-events: none !important; }
  .thumbnails-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.14) transparent; }
  .thumbnails-scroll::-webkit-scrollbar { width: 4px; }
  .thumbnails-scroll::-webkit-scrollbar-track { background: transparent; }
  .thumbnails-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 2px; }
  .thumbnails-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.26); }
`;

// Ghost fly duration (ms) — tile crossfade starts after this
const FLY_MS   = 200;
// Crossfade duration (ms)
const FADE_MS  = 140;

export default function Thumbnails({ slug, slideCount, activeSlide, onSelect, onReorder, initialOrder, thumbV = 2 }) {
  const [order,        setOrder]        = useState(() => initialOrder || Array.from({ length: slideCount }, (_, i) => i));
  const [dragging,     setDragging]     = useState(null);
  const [dragOver,     setDragOver]     = useState(null);
  const [dragXY,       setDragXY]       = useState({ x: 0, y: 0 });
  const [dragOffsetY,  setDragOffsetY]  = useState(TILE_H / 2);
  const [dragGhostX,   setDragGhostX]   = useState(0);
  const [justLanded,   setJustLanded]   = useState(null);
  const [noTransition, setNoTransition] = useState(false);
  // Ghost fly-to target — when set, ghost CSS-transitions to the tile's DOM position
  const [ghostTarget,  setGhostTarget]  = useState(null); // { left, top } | null
  // Step 1: tile fades in (ghost still visible)
  const [tileReveal,   setTileReveal]   = useState(false);
  // Step 2: ghost fades out (tile already visible)
  const [ghostFade,    setGhostFade]    = useState(false);

  const [showCountTooltip, setShowCountTooltip] = useState(false);
  const scrollTooltipTimer = useRef(null);

  const scrollRef      = useRef(null);
  const rafRef         = useRef(null);
  const scrollDirRef   = useRef(0);
  const dragOverRef    = useRef(null);
  const orderRef       = useRef(order);
  const activeSlideRef = useRef(activeSlide);
  const onReorderRef   = useRef(onReorder);
  // Blocks onMove from moving the ghost while it's flying to target
  const isFinishingRef = useRef(false);

  useEffect(() => { orderRef.current = order; });
  useEffect(() => { activeSlideRef.current = activeSlide; });
  useEffect(() => { onReorderRef.current = onReorder; });

  useEffect(() => {
    setOrder(initialOrder || Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.body.classList.toggle('thumbnails-dragging', dragging !== null);
    return () => document.body.classList.remove('thumbnails-dragging');
  }, [dragging]);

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
  useEffect(() => () => clearTimeout(scrollTooltipTimer.current), []);

  // ── Pointer drag ──────────────────────────────────────────────
  const pendingDrag = useRef(null);

  const handleTilePointerDown = useCallback((pos, e) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pendingDrag.current = {
      pos,
      startX:   e.clientX,
      startY:   e.clientY,
      tileLeft: rect.left,
      offsetY:  e.clientY - rect.top,
    };
  }, []);

  const DRAG_THRESHOLD = 6;

  useEffect(() => {
    if (dragging === null) {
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
          setDragOffsetY(p.offsetY);
          setDragGhostX(p.tileLeft);
          setGhostTarget(null);
          setGhostFade(false);
          setTileReveal(false);
          isFinishingRef.current = false;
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
      if (isFinishingRef.current) return;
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
      const dropPos = dragOverRef.current;
      const srcPos  = dragging;

      if (dropPos !== null && dropPos !== srcPos) {
        const currentOrder = orderRef.current;
        const next = [...currentOrder];
        const [moved] = next.splice(srcPos, 1);
        next.splice(srcPos < dropPos ? dropPos - 1 : dropPos, 0, moved);

        setNoTransition(true);
        requestAnimationFrame(() => requestAnimationFrame(() => setNoTransition(false)));
        setOrder(next);

        const newActivePos = next.indexOf(currentOrder[activeSlideRef.current]);
        onReorderRef.current?.(next, newActivePos >= 0 ? newActivePos : activeSlideRef.current);

        const insertAt = srcPos < dropPos ? dropPos - 1 : dropPos;

        // Freeze ghost position, keep tile invisible (dragging = insertAt → isSource = true)
        isFinishingRef.current = true;
        setDragging(insertAt);
        setDragOver(null);
        dragOverRef.current = null;

        // After React renders the new order, read the tile's DOM position
        // and fly the ghost there
        requestAnimationFrame(() => {
          const tileEl = scrollRef.current?.querySelector(`[data-drag-pos="${insertAt}"]`);
          if (!tileEl) {
            // Fallback: no animation
            isFinishingRef.current = false;
            setDragging(null);
            setGhostTarget(null);
            return;
          }
          const rect = tileEl.getBoundingClientRect();
          setGhostTarget({ left: rect.left, top: rect.top });

          // Phase 2a: tile fades in (ghost still visible)
          setTimeout(() => {
            setTileReveal(true);
            // Phase 2b: ghost fades out (tile already visible)
            setTimeout(() => {
              setGhostFade(true);
              setTimeout(() => {
                isFinishingRef.current = false;
                setTileReveal(false);
                setGhostTarget(null);
                setGhostFade(false);
                setDragging(null);
              }, FADE_MS);
            }, FADE_MS);
          }, FLY_MS);
        });
      } else {
        setDragging(null);
        setDragOver(null);
        dragOverRef.current = null;
      }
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

  // Ghost image: after reorder dragging points to insertAt, order[insertAt] is correct origIdx
  const ghostOrigIdx = dragging !== null ? order[dragging] : 0;

  return (
    <div
      style={{ width: 252, height: '100%', background: t.bg, borderRight: `1px solid ${t.border}`, flexShrink: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}
    >
      <style>{KEYFRAMES}</style>

      {/* Scroll container */}
      <div
        ref={scrollRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onScroll={() => {
          setShowCountTooltip(true);
          clearTimeout(scrollTooltipTimer.current);
          scrollTooltipTimer.current = setTimeout(() => setShowCountTooltip(false), 1200);
        }}
        className="thumbnails-scroll"
        style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px 10px', outline: 'none' }}
      >
        <div style={{ display: 'flex', gap: TILE_GAP }}>

          {/* Static numbers column */}
          <div style={{ width: NUM_W, flexShrink: 0 }}>
            {order.map((_, i) => (
              <div key={i} style={{
                height: TILE_H, marginBottom: 8, paddingTop: 6,
                textAlign: 'center', fontSize: 12, fontWeight: 400,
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
                  thumbV={thumbV}
                  // Tile fades in before ghost disappears
                  fadingIn={tileReveal && dragging === pos}
                  onMouseDown={() => { if (pos !== activeSlide) onSelect(pos); }}
                  onPointerDown={(e) => handleTilePointerDown(pos, e)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating drag ghost */}
      {/* Slide count tooltip — fades in on scroll */}
      <div style={{
        position: 'absolute', bottom: 12, left: 0, right: 0,
        display: 'flex', justifyContent: 'center',
        pointerEvents: 'none', zIndex: 10,
        opacity: showCountTooltip ? 1 : 0,
        transition: 'opacity 180ms ease',
      }}>
        <div style={{
          background: 'rgba(22,18,30,0.88)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 8, padding: '4px 10px',
          fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.7)',
          fontFamily: t.font, fontVariantNumeric: 'tabular-nums',
          backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
        }}>
          {slideCount} total slides
        </div>
      </div>

      {dragging !== null && createPortal(
        <div style={{
          position:      'fixed',
          left:          ghostTarget ? ghostTarget.left : dragGhostX,
          top:           ghostTarget ? ghostTarget.top  : dragXY.y - dragOffsetY,
          width:         TILE_W,
          height:        TILE_H,
          borderRadius:  6,
          overflow:      'hidden',
          pointerEvents: 'none',
          zIndex:        9999,
          opacity:       ghostFade ? 0 : 1,
          boxShadow:     ghostTarget ? 'none' : `0 12px 32px rgba(0,0,0,0.55)`,
          border:        `1px solid ${t.border}`,
          background:    `${t.surface2} url("/decks/thumbs/${slug}/${ghostOrigIdx + 1}.jpg?v=${thumbV}") center/cover no-repeat`,
          transition:    ghostTarget
            ? `left ${FLY_MS}ms cubic-bezier(0.32,0.72,0,1), top ${FLY_MS}ms cubic-bezier(0.32,0.72,0,1), opacity ${FADE_MS}ms ease, border-radius 80ms ease, box-shadow 80ms ease`
            : 'none',
        }} />,
        document.body
      )}
    </div>
  );
}

// ── Individual tile ───────────────────────────────────────────
function Tile({ slug, origIdx, pos, active, isSource, justLanded, deltaY, noTransition, thumbV,
                fadingIn, onMouseDown, onPointerDown }) {
  const [hovered, setHovered] = useState(false);

  const boxShadow   = active ? `0 0 0 3px ${t.surface1}, 0 0 0 5px ${t.accent}` : 'none';
  const borderColor = active ? 'transparent' : hovered ? t.borderHover : t.border;

  // During crossfade: tile transitions from 0→1 opacity while ghost fades 1→0
  const opacity = isSource && !fadingIn ? 0 : 1;

  return (
    <div
      data-drag-pos={pos}
      onMouseDown={onMouseDown}
      onPointerDown={onPointerDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        marginBottom: 8,
        opacity,
        transform:    `translateY(${deltaY}px)`,
        transition:   noTransition
          ? `opacity ${FADE_MS}ms ease`
          : `opacity ${FADE_MS}ms ease, transform 150ms ease-out`,
        userSelect:   'none',
        flexShrink:   0,
        willChange:   deltaY !== 0 ? 'transform' : 'auto',
        cursor:       'default',
      }}
    >
      <div style={{
        position:     'relative',
        width:        TILE_W,
        height:       TILE_H,
        borderRadius: 6,
        border:       `1px solid ${borderColor}`,
        overflow:     'hidden',
        transition:   'border-color 140ms ease, box-shadow 180ms ease',
        boxShadow,
        background:   t.surface2,
      }}>
        {/* Thumbnail image — pointerEvents:none so drag events reach the wrapper */}
        <img
          src={`/decks/thumbs/${slug}/${origIdx + 1}.jpg?v=${thumbV}`}
          alt=""
          draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }}
        />
        {/* Skeleton shimmer shown until image loads */}
        <SkeletonOverlay src={`/decks/thumbs/${slug}/${origIdx + 1}.jpg?v=${thumbV}`} />
      </div>
    </div>
  );
}

// ── Skeleton overlay ──────────────────────────────────────────
function SkeletonOverlay({ src }) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded) return;
    const img = new Image();
    img.onload = img.onerror = () => setLoaded(true);
    img.src = src;
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loaded) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, background: t.surface2, pointerEvents: 'none', overflow: 'hidden' }}>
      <div style={{
        position:   'absolute',
        top: 0, bottom: 0, left: '-100%', width: '60%',
        background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.055) 50%, transparent 100%)',
        animation:  'shimmer 1.5s linear infinite',
      }} />
    </div>
  );
}
