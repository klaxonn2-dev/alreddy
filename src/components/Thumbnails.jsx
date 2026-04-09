import { useState, useRef, useCallback, useEffect } from 'react';
import { t } from '../tokens';

// Preview iframe: 1440×810 deck scaled to fit 216px wide panel
const PREV_W = 216;
const PREV_H = Math.round(PREV_W * (810 / 1440)); // 121.5 → 122

export default function Thumbnails({ slug, slideCount, activeSlide, isPresenter, onSelect, onReorder }) {
  // Slide order: array of original indices
  const [order, setOrder] = useState(() => Array.from({ length: slideCount }, (_, i) => i));

  // Drag state
  const [dragging, setDragging] = useState(null);   // origIndex being dragged
  const [dragOver, setDragOver] = useState(null);   // position index in order[] where drop would land

  // Hover preview
  const [hoveredPos, setHoveredPos] = useState(null);  // position in order[]
  const [previewReady, setPreviewReady] = useState(false);
  const previewRef = useRef(null);
  const previewLoadedRef = useRef(false);
  const pendingNavRef = useRef(null);

  // Rebuild order when slideCount changes
  useEffect(() => {
    setOrder(Array.from({ length: slideCount }, (_, i) => i));
  }, [slideCount]);

  // Navigate preview iframe when hovered slide changes
  useEffect(() => {
    const origIdx = hoveredPos !== null ? order[hoveredPos] : null;
    if (origIdx === null) return;
    if (previewLoadedRef.current && previewRef.current) {
      previewRef.current.contentWindow?.postMessage({ type: 'goTo', index: origIdx }, '*');
    } else {
      pendingNavRef.current = origIdx;
    }
  }, [hoveredPos, order]);

  const handlePreviewLoad = useCallback(() => {
    previewLoadedRef.current = true;
    setPreviewReady(true);
    // Navigate to the pending slide if we got a hover before the iframe loaded
    if (pendingNavRef.current !== null && previewRef.current) {
      previewRef.current.contentWindow?.postMessage({ type: 'goTo', index: pendingNavRef.current }, '*');
      pendingNavRef.current = null;
    }
  }, []);

  // ── Drag & drop ──────────────────────────────────────────────
  const handleDragStart = useCallback((pos) => {
    if (!isPresenter) return;
    setDragging(pos);
  }, [isPresenter]);

  const handleDragOver = useCallback((pos) => {
    if (dragging === null) return;
    setDragOver(pos);
  }, [dragging]);

  const handleDrop = useCallback((dropPos) => {
    if (dragging === null || dragging === dropPos) {
      setDragging(null);
      setDragOver(null);
      return;
    }
    const newOrder = [...order];
    const [moved] = newOrder.splice(dragging, 1);
    const insertAt = dragging < dropPos ? dropPos - 1 : dropPos;
    newOrder.splice(insertAt, 0, moved);
    setOrder(newOrder);
    setDragging(null);
    setDragOver(null);
    onReorder?.(newOrder);
  }, [dragging, order, onReorder]);

  const handleDragEnd = useCallback(() => {
    setDragging(null);
    setDragOver(null);
  }, []);

  // ── Hover preview position ────────────────────────────────────
  const itemRefs = useRef({});

  return (
    <div style={{
      width: 164,
      background: t.surface1,
      borderRight: `1px solid ${t.border}`,
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
    }}>
      {/* Header */}
      <div style={{
        padding: '12px 12px 8px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        <span style={{
          fontSize: 10, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', fontFamily: t.font,
        }}>
          Slides
        </span>
        <span style={{
          fontSize: 11, color: t.textMuted, fontFamily: t.font,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {slideCount}
        </span>
      </div>

      {/* Scrollable list */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}>
        {order.map((origIdx, pos) => (
          <ThumbItem
            key={origIdx}
            pos={pos}
            origIdx={origIdx}
            active={origIdx === activeSlide}
            hovered={hoveredPos === pos}
            dragging={dragging === pos}
            isDragTarget={dragOver === pos && dragging !== null && dragging !== pos}
            isPresenter={isPresenter}
            itemRef={(el) => { itemRefs.current[pos] = el; }}
            onClick={() => onSelect(origIdx)}
            onMouseEnter={() => setHoveredPos(pos)}
            onMouseLeave={() => setHoveredPos(null)}
            onDragStart={() => handleDragStart(pos)}
            onDragOver={() => handleDragOver(pos)}
            onDrop={() => handleDrop(pos)}
            onDragEnd={handleDragEnd}
          />
        ))}
      </div>

      {/* ── Slide preview panel ───────────────────────────────── */}
      {/* position:fixed so it's not clipped by the sidebar's overflow:hidden */}
      <div style={{
        position: 'fixed',
        left: 172,   // 164px sidebar + 8px gap
        top: 60,     // below topbar (52px) + small margin
        width: PREV_W,
        height: PREV_H,
        borderRadius: t.r.lg,
        border: `1px solid ${t.borderHover}`,
        background: '#0d0d0d',
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 50,
        opacity: hoveredPos !== null ? 1 : 0,
        transform: hoveredPos !== null ? 'translateX(0) scale(1)' : 'translateX(-8px) scale(0.97)',
        transition: 'opacity 160ms cubic-bezier(0.32,0.72,0,1), transform 160ms cubic-bezier(0.32,0.72,0,1)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      }}>
        {/* Scale the 1440×810 iframe down to PREV_W × PREV_H */}
        <iframe
          ref={previewRef}
          src={`/decks/${slug}.html?embed`}
          onLoad={handlePreviewLoad}
          style={{
            width: 1440,
            height: 810,
            border: 'none',
            transformOrigin: 'top left',
            transform: `scale(${PREV_W / 1440})`,
            display: 'block',
            pointerEvents: 'none',
          }}
          title="Slide preview"
          tabIndex={-1}
        />
        {/* Label */}
        {hoveredPos !== null && (
          <div style={{
            position: 'absolute',
            bottom: 6,
            right: 8,
            fontSize: 10,
            fontWeight: 600,
            color: 'rgba(255,255,255,0.4)',
            fontFamily: t.font,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '0.05em',
            pointerEvents: 'none',
          }}>
            {order[hoveredPos] + 1}
          </div>
        )}
      </div>
    </div>
  );
}

function ThumbItem({
  pos, origIdx, active, hovered, dragging, isDragTarget, isPresenter,
  itemRef, onClick, onMouseEnter, onMouseLeave,
  onDragStart, onDragOver, onDrop, onDragEnd,
}) {
  return (
    <button
      ref={itemRef}
      draggable={isPresenter}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; onDragOver(); }}
      onDrop={(e) => { e.preventDefault(); onDrop(); }}
      onDragEnd={onDragEnd}
      title={`Slide ${origIdx + 1}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '7px 12px',
        borderRadius: t.r.md,
        background: active ? t.surface3 : (hovered ? t.surface2 : 'transparent'),
        border: `1px solid ${isDragTarget ? t.accent + '50' : (active ? t.borderHover : 'transparent')}`,
        borderTop: isDragTarget ? `2px solid ${t.accent}` : undefined,
        cursor: isPresenter ? 'grab' : 'pointer',
        transition: 'background 150ms, border 150ms, opacity 150ms',
        textAlign: 'left',
        fontFamily: t.font,
        opacity: dragging ? 0.35 : 1,
        flexShrink: 0,
      }}
    >
      {/* Accent line */}
      <div style={{
        width: 3,
        height: 20,
        borderRadius: 2,
        background: active ? t.accent : 'transparent',
        flexShrink: 0,
        transition: t.trans,
      }} />
      {/* Number */}
      <span style={{
        fontSize: 12,
        fontWeight: active ? 600 : 400,
        color: active ? t.text : (hovered ? t.textSub : t.textMuted),
        fontVariantNumeric: 'tabular-nums',
        transition: t.trans,
        lineHeight: 1,
      }}>
        {String(origIdx + 1).padStart(2, '0')}
      </span>

      {/* Drag handle — visible on hover for presenter */}
      {isPresenter && (
        <div style={{
          marginLeft: 'auto',
          opacity: hovered ? 0.35 : 0,
          transition: t.trans,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
        }}>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <circle cx="3" cy="3" r="1" fill={t.textMuted}/>
            <circle cx="7" cy="3" r="1" fill={t.textMuted}/>
            <circle cx="3" cy="7" r="1" fill={t.textMuted}/>
            <circle cx="7" cy="7" r="1" fill={t.textMuted}/>
          </svg>
        </div>
      )}
    </button>
  );
}
