import { useState, useRef, useCallback, useEffect } from 'react';
import { t } from '../tokens';

// Tile dimensions — fits the 196px inner width at 16:9
const TILE_W = 180;
const TILE_H = Math.round(TILE_W * 810 / 1440); // 101
const SCALE  = TILE_W / 1440;                    // ~0.125

export default function Thumbnails({ slug, slideCount, activeSlide, isPresenter, onSelect, onReorder }) {
  const [order, setOrder]       = useState(() => Array.from({ length: slideCount }, (_, i) => i));
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  // ── Drag & drop ──────────────────────────────────────────────
  const handleDragStart = useCallback((pos) => { if (isPresenter) setDragging(pos); }, [isPresenter]);
  const handleDragOver  = useCallback((pos) => { if (dragging !== null) setDragOver(pos); }, [dragging]);
  const handleDragEnd   = useCallback(() => { setDragging(null); setDragOver(null); }, []);

  const handleDrop = useCallback((dropPos) => {
    if (dragging === null || dragging === dropPos) { setDragging(null); setDragOver(null); return; }
    const next = [...order];
    const [moved] = next.splice(dragging, 1);
    next.splice(dragging < dropPos ? dropPos - 1 : dropPos, 0, moved);
    setOrder(next);
    setDragging(null);
    setDragOver(null);
    onReorder?.(next);
  }, [dragging, order, onReorder]);

  return (
    <div style={{
      width: 200,
      background: t.surface1,
      borderRight: `1px solid ${t.border}`,
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
    }}>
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

      {/* Tile list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: 0 }}>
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
            onDragOver={() => handleDragOver(pos)}
            onDrop={() => handleDrop(pos)}
            onDragEnd={handleDragEnd}
          />
        ))}
      </div>
    </div>
  );
}

function Tile({ slug, origIdx, pos, active, isPresenter, dragging, isDragTarget,
                onClick, onDragStart, onDragOver, onDrop, onDragEnd }) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [loaded,     setLoaded]     = useState(false);
  const [hovered,    setHovered]    = useState(false);
  const rootRef = useRef(null);

  // Lazy-load: start loading once within 400px of viewport
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShouldLoad(true); io.disconnect(); } },
      { rootMargin: '400px' }
    );
    if (rootRef.current) io.observe(rootRef.current);
    return () => io.disconnect();
  }, []);

  const borderColor = active
    ? t.accent
    : hovered
      ? t.borderHover
      : t.border;

  return (
    <div
      ref={rootRef}
      draggable={isPresenter}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
      onDragOver={(e)  => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; onDragOver(); }}
      onDrop={(e)      => { e.preventDefault(); onDrop(); }}
      onDragEnd={onDragEnd}
      style={{
        cursor: isPresenter ? 'grab' : 'pointer',
        opacity: dragging ? 0.35 : 1,
        marginBottom: 8,
        paddingTop: isDragTarget ? 4 : 0,
        borderTop: isDragTarget ? `2px solid ${t.accent}` : '2px solid transparent',
        transition: 'opacity 150ms, padding-top 100ms',
        userSelect: 'none',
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
        {/* Scaled iframe */}
        {shouldLoad && (
          <iframe
            src={`/decks/${slug}.html?embed#${origIdx + 1}`}
            onLoad={() => setLoaded(true)}
            style={{
              width: 1440,
              height: 810,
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

        {/* Skeleton — shown until iframe is loaded */}
        {(!shouldLoad || !loaded) && (
          <div style={{
            position: 'absolute', inset: 0,
            background: t.surface2,
            overflow: 'hidden',
          }}>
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
        marginTop: 4,
        paddingLeft: 2,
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
  );
}
