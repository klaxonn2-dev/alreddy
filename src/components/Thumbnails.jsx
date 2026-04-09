import { useState } from 'react';
import { t } from '../tokens';

function ThumbItem({ index, active, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={() => onClick(index)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={`Slide ${index + 1}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '7px 12px',
        borderRadius: t.r.md,
        background: active ? t.surface3 : hovered ? t.surface2 : 'transparent',
        border: `1px solid ${active ? t.borderHover : 'transparent'}`,
        cursor: 'pointer',
        transition: t.trans,
        textAlign: 'left',
        fontFamily: t.font,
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
        color: active ? t.text : hovered ? t.textSub : t.textMuted,
        fontVariantNumeric: 'tabular-nums',
        transition: t.trans,
        lineHeight: 1,
      }}>
        {String(index + 1).padStart(2, '0')}
      </span>
    </button>
  );
}

export default function Thumbnails({ slideCount, activeSlide, onSelect }) {
  return (
    <div style={{
      width: 164,
      background: t.surface1,
      borderRight: `1px solid ${t.border}`,
      overflowY: 'auto',
      flexShrink: 0,
      padding: '12px 8px',
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
    }}>
      {/* Header */}
      <div style={{
        padding: '4px 12px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <span style={{
          fontSize: 10,
          fontWeight: 600,
          color: t.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          fontFamily: t.font,
        }}>
          Slides
        </span>
        <span style={{
          fontSize: 11,
          color: t.textMuted,
          fontFamily: t.font,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {slideCount}
        </span>
      </div>

      {Array.from({ length: slideCount }, (_, i) => (
        <ThumbItem
          key={i}
          index={i}
          active={i === activeSlide}
          onClick={onSelect}
        />
      ))}
    </div>
  );
}
