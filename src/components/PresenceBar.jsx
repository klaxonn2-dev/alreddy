import { useState, useEffect } from 'react';
import { useOthers, useSelf } from '../liveblocks.config';
import { t } from '../tokens';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];

function getColor(name) {
  const code = (name || '').charCodeAt(0);
  return PALETTE[code % PALETTE.length];
}

function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'copresenter') return 'Co-presenter';
  if (role === 'viewer') return 'Viewer';
  return '';
}

function Avatar({ name, avatar, role, isYou, zIndex }) {
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);
  const color = getColor(name);
  const initial = (name || '?').charAt(0).toUpperCase();
  const label = roleLabel(role);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 16);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        zIndex: hovered ? 20 : zIndex,
        marginLeft: visible ? -8 : -28,
        flexShrink: 0,
        transition: 'margin-left 200ms ease-out, transform 200ms ease-out',
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
      }}
    >
      <div style={{ animation: 'avatarIn 200ms ease-out' }}>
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
      </div>

      {hovered && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 10px)',
          left: '50%',
          background: t.surface3,
          border: `1px solid ${t.border}`,
          borderRadius: t.r.sm,
          padding: '6px 10px',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 50,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          animation: 'tooltipIn 120ms ease forwards',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: t.text, fontFamily: t.font, textAlign: 'center' }}>
            {isYou ? `${name} (you)` : name}
          </div>
          {label && (
            <div style={{ fontSize: 11, fontWeight: 500, color: t.textMuted, fontFamily: t.font, marginTop: 2, textAlign: 'center' }}>
              {label}
            </div>
          )}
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
      <style>{`
        @keyframes tooltipIn { from { opacity:0; transform:translateX(-50%) translateY(-4px); } to { opacity:1; transform:translateX(-50%) translateY(0); } }
        @keyframes avatarIn  { from { opacity:0; transform:scale(0.6); } to { opacity:1; transform:scale(1); } }
      `}</style>
      {self && (
        <Avatar
          name={self.info?.name || self.presence?.name || 'You'}
          avatar={self.info?.avatar || self.presence?.avatar}
          role={self.presence?.role}
          isYou
          zIndex={total + 2}
        />
      )}
      {others.slice(0, MAX).map((other, i) => (
        <Avatar
          key={other.connectionId}
          name={other.info?.name || other.presence?.name || 'Someone'}
          avatar={other.info?.avatar || other.presence?.avatar}
          role={other.presence?.role}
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
