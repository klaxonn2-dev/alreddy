import { useState, useRef, useCallback, useEffect } from 'react';
import { t } from '../tokens';

const TILE_W      = 180;
const TILE_H      = Math.round(TILE_W * 810 / 1440); // 101
const SCALE       = TILE_W / 1440;
const SCROLL_ZONE = 64;   // px from edge → trigger auto-scroll
const SCROLL_SPEED = 10;  // px per rAF frame

export default function Thumbnails({ slug, slideCount, activeSlide, isPresenter, onSelect, onReorder }) {
  const [order, setOrder]       = useState(() => Array.from({ length: slideCount }, (_, i) => i));
  const [dragging, setDragging] = useState(null);  // pos index
  const [dragOver, setDragOver] = useState(null);  // pos index (drop target)

  // Refs for auto-scroll
  const scrollRef      = useRef(null);
  const rafRef         = useRef(null);
  const scrollDirRef   = useRef(0);          // -1 | 0 | 1
  const lastCursorRef  = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  // ── Auto-scroll rAF loop ──────────────────────────────────────
  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    cancelAnimationFrame(rafRef.current);
  }, []);

  const doAutoScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || scrollDirRef.current === 0) return;

    el.scrollTop += scrollDirRef.current * SCROLL_SPEED;

    // Re-detect which tile is under the cursor after the scroll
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
    if (clientY < top + SCROLL_ZONE && el.scrollTop > 0)
      dir = -1;
    else if (clientY > bottom - SCROLL_ZONE && el.scrollTop < el.scrollHeight - el.clientHeight)
      dir = 1;

    if (dir !== scrollDirRef.current) {
      scrollDirRef.current = dir;
      cancelAnimationFrame(rafRef.current);
      if (dir !== 0) rafRef.current = requestAnimationFrame(doAutoScroll);
    }
  }, [doAutoScroll]);

  // Stop auto-scroll when drag leaves the whole sidebar
  const handleSidebarDragLeave = useCallback((e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) stopAutoScroll();
  }, [stopAutoScroll]);

  // ── Drag handlers ─────────────────────────────────────────────
  const handleDragStart = useCallback((pos) => {
    if (!isPresenter) return;
    setDragging(pos);
    setDragOver(pos);
  }, [isPresenter]);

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
    // Adjust index because we removed an element
    const insertAt = dragging < dropPos ? dropPos - 1 : dropPos;
    next.splice(insertAt, 0, moved);
    setOrder(next);
    setDragging(null);
    setDragOver(null);
    onReorder?.(next);
  }, [dragging, order, onReorder, stopAutoScroll]);

  // Cleanup rAF on unmount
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
        style={{ flex: 1, overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column' }}
      >
        {order.map((origIdx, pos) => (
          <Tile
            key={origIdx}
            slug={slug}
            origIdx={origIdx}
            pos={pos}
            active={origIdx === activeSlide}
            isPresenter={isPresenter}
            dragging={dragging === pos}
            isDragTarget={dragOver === pos && dragging !== null && dragging !== pos}
            onClick={() => onSelect(origIdx)}
            onDragStart={() => handleDragStart(pos)}
            onDragOver={(e) => handleTileDragOver(pos, e)}
            onDrop={() => handleDrop(pos)}
            onDragEnd={handleDragEnd}
          />
        ))}

        {/* Drop target at the very end of the list */}
        {dragging !== null && dragOver === order.length && (
          <DropLine />
        )}
      </div>
    </div>
  );
}

// ── Visible drop indicator ────────────────────────────────────
function DropLine() {
  return (
    <div style={{
      height: 2,
      borderRadius: 1,
      background: t.accent,
      boxShadow: `0 0 6px ${t.accent}80`,
      margin: '0 2px 8px',
    }} />
  );
}

// ── Individual tile ───────────────────────────────────────────
function Tile({ slug, origIdx, pos, active, isPresenter, dragging, isDragTarget,
                onClick, onDragStart, onDragOver, onDrop, onDragEnd }) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [loaded,     setLoaded]     = useState(false);
  const [hovered,    setHovered]    = useState(false);
  const rootRef = useRef(null);

  // Lazy-load: start loading once near viewport
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShouldLoad(true); io.disconnect(); } },
      { rootMargin: '400px' }
    );
    if (rootRef.current) io.observe(rootRef.current);
    return () => io.disconnect();
  }, []);

  const borderColor = active ? t.accent : hovered ? t.borderHover : t.border;

  return (
    <>
      {/* Drop line ABOVE this tile when it's the target */}
      {isDragTarget && <DropLine />}

      <div
        ref={rootRef}
        data-drag-pos={pos}
        draggable={isPresenter}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
        onDragOver={(e)  => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; onDragOver(e); }}
        onDrop={(e)      => { e.preventDefault(); onDrop(); }}
        onDragEnd={onDragEnd}
        style={{
          cursor: isPresenter ? 'grab' : 'pointer',
          opacity: dragging ? 0.3 : 1,
          marginBottom: 8,
          transition: 'opacity 150ms',
          userSelect: 'none',
          flexShrink: 0,
        }}
      >
        {/* Thumbnail frame */}
        <div style={{
          width: TILE_W,
          height: TILE_H,
          borderRadius: 6,
          overflow: 'hidden',
          border: `1.5px solid ${borderColor}`,
          background: t.surface3,
          position: 'relative',
          transition: 'border-color 140ms',
          boxShadow: active ? `0 0 0 1px ${t.accent}30` : 'none',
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

          {/* Shimmer skeleton until loaded */}
          {(!shouldLoad || !loaded) && (
            <div style={{ position: 'absolute', inset: 0, background: t.surface2, overflow: 'hidden' }}>
              <style>{`@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}`}</style>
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
        }}>
          {String(origIdx + 1).padStart(2, '0')}
        </div>
      </div>
    </>
  );
}
