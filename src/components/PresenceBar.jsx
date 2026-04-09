import { useState } from 'react';
import { useOthers, useSelf } from '../liveblocks.config';
import { t } from '../tokens';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];

function getColor(name) {
  const code = (name || '').charCodeAt(0);
  return PALETTE[code % PALETTE.length];
}

function Avatar({ name, avatar, isYou, zIndex }) {
  const [hovered, setHovered] = useState(false);
  const color = getColor(name);
  const initial = (name || '?').charAt(0).toUpperCase();

  return (
    <div
      title={isYou ? `${name} (you)` : name}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        zIndex: hovered ? 20 : zIndex,
        marginLeft: -8,
        flexShrink: 0,
        transition: t.trans,
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
      }}
    >
      {/* Outer ring for "you" */}
      <div style={{
        width: 28,
        height: 28,
        borderRadius: '50%',
        background: color,
        border: `2px solid ${isYou ? t.accent : t.surface1}`,
        boxShadow: isYou ? `0 0 0 1px ${t.accent}40` : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 11,
        fontWeight: 700,
        color: '#fff',
        fontFamily: t.font,
        overflow: 'hidden',
        position: 'relative',
        transition: t.trans,
      }}>
        {initial}
        {avatar && (
          <img
            src={avatar}
            alt=""
            onError={(e) => { e.target.style.display = 'none'; }}
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%',
              objectFit: 'cover', borderRadius: '50%',
            }}
          />
        )}
      </div>

      {/* Tooltip */}
      {hovered && (
        <div style={{
          position: 'absolute',
          bottom: 'calc(100% + 6px)',
          left: '50%',
          transform: 'translateX(-50%)',
          background: t.surface3,
          border: `1px solid ${t.border}`,
          borderRadius: t.r.sm,
          padding: '4px 8px',
          fontSize: 11,
          color: t.text,
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          fontFamily: t.font,
          fontWeight: 500,
        }}>
          {isYou ? `${name} (you)` : name}
        </div>
      )}
    </div>
  );
}

export default function PresenceBar() {
  const self = useSelf();
  const others = useOthers();
  const MAX = 5;
  const total = others.length;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      paddingLeft: 8,
    }}>
      {self && (
        <Avatar
          name={self.info?.name || 'You'}
          avatar={self.info?.avatar}
          isYou
          zIndex={total + 2}
        />
      )}
      {others.slice(0, MAX).map((other, i) => (
        <Avatar
          key={other.connectionId}
          name={other.info?.name || 'Someone'}
          avatar={other.info?.avatar}
          isYou={false}
          zIndex={total - i}
        />
      ))}
      {total > MAX && (
        <div style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: t.surface3,
          border: `2px solid ${t.surface1}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          fontWeight: 600,
          color: t.textMuted,
          marginLeft: -8,
          fontFamily: t.font,
        }}>
          +{total - MAX}
        </div>
      )}
    </div>
  );
}
