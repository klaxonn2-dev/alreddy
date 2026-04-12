import { useState, useEffect, useRef } from 'react';
import { useOthers, useSelf } from '../liveblocks.config';
import { t } from '../tokens';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
const GRACE_MS = 3000; // hold before starting exit animation
const ANIM_MS  = 250;  // exit animation duration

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

// Stable key: prefer userId from presence (survives reconnects), fall back to connectionId
function getKey(other) {
  return other.presence?.userId || `c-${other.connectionId}`;
}

function Avatar({ name, avatar, role, isYou, zIndex, leaving }) {
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);
  const color = getColor(name);
  const initial = (name || '?').charAt(0).toUpperCase();
  const label = roleLabel(role);

  useEffect(() => {
    if (leaving) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), 16);
    return () => clearTimeout(timer);
  }, [leaving]);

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
        transform: hovered && !leaving ? 'translateY(-2px)' : 'translateY(0)',
      }}
    >
      <div style={{ animation: leaving ? 'avatarOut 200ms ease-out forwards' : 'avatarIn 200ms ease-out' }}>
        <div style={{
          width: 28, height: 28, borderRadius: '50%',
          background: color,
          border: `2px solid ${isYou ? t.accent : t.surface1}`,
          boxShadow: isYou ? '0 0 0 1px var(--accent-alpha-40)' : 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, color: '#fff', fontFamily: t.font,
          overflow: 'hidden', position: 'relative', transition: t.trans,
        }}>
          {initial}
          {avatar && (
            <img src={avatar} alt=""
              onError={(e) => { e.target.style.display = 'none'; }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
            />
          )}
        </div>
      </div>

      {hovered && !leaving && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 10px)', left: '50%',
          background: t.surface3, border: `1px solid ${t.border}`,
          borderRadius: t.r.sm, padding: '6px 10px',
          pointerEvents: 'none', whiteSpace: 'nowrap', zIndex: 50,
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
  const self   = useSelf();
  const others = useOthers();
  const MAX    = 5;

  // slots: Map<key, { other, phase: 'active'|'grace'|'leaving', graceTimer, animTimer }>
  // Keyed by userId so reconnects (new connectionId, same userId) don't flicker.
  const slotsRef = useRef(new Map());
  const [, setTick] = useState(0); // force re-renders when slots change

  useEffect(() => {
    const slots = slotsRef.current;
    const currentMap = new Map(others.map(o => [getKey(o), o]));

    // Update / restore users that are currently online
    for (const [key, other] of currentMap) {
      const existing = slots.get(key);
      if (existing) {
        // Cancel any pending removal (handles reconnects)
        clearTimeout(existing.graceTimer);
        clearTimeout(existing.animTimer);
      }
      slots.set(key, { other, phase: 'active', graceTimer: null, animTimer: null });
    }

    // Start grace timers for users that just disappeared
    for (const [key, slot] of slots) {
      if (!currentMap.has(key) && slot.phase === 'active') {
        const graceTimer = setTimeout(() => {
          const s = slots.get(key);
          if (!s) return;
          // Grace expired — play exit animation
          const animTimer = setTimeout(() => {
            slots.delete(key);
            setTick(n => n + 1);
          }, ANIM_MS);
          slots.set(key, { ...s, phase: 'leaving', graceTimer: null, animTimer });
          setTick(n => n + 1);
        }, GRACE_MS);
        slots.set(key, { ...slot, phase: 'grace', graceTimer });
      }
    }

    setTick(n => n + 1);
  }, [others]);

  // Cleanup all timers on unmount
  useEffect(() => () => {
    for (const slot of slotsRef.current.values()) {
      clearTimeout(slot.graceTimer);
      clearTimeout(slot.animTimer);
    }
  }, []);

  const allSlots   = [...slotsRef.current.values()];
  const active     = allSlots.filter(s => s.phase === 'active').slice(0, MAX);
  const departing  = allSlots.filter(s => s.phase === 'grace' || s.phase === 'leaving');
  const renderList = [...active, ...departing];
  const total      = others.length;

  return (
    <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 8 }}>
      <style>{`
        @keyframes tooltipIn { from { opacity:0; transform:translateX(-50%) translateY(-4px); } to { opacity:1; transform:translateX(-50%) translateY(0); } }
        @keyframes avatarIn  { from { opacity:0; transform:scale(0.9); } to { opacity:1; transform:scale(1); } }
        @keyframes avatarOut { from { opacity:1; transform:scale(1); } to { opacity:0; transform:scale(0.9); } }
      `}</style>

      {self && (
        <Avatar
          name={self.info?.name || self.presence?.name || 'You'}
          avatar={self.info?.avatar || self.presence?.avatar}
          role={self.presence?.role}
          isYou leaving={false}
          zIndex={total + 2}
        />
      )}

      {renderList.map((slot, i) => (
        <Avatar
          key={getKey(slot.other)}
          name={slot.other.info?.name || slot.other.presence?.name || 'Someone'}
          avatar={slot.other.info?.avatar || slot.other.presence?.avatar}
          role={slot.other.presence?.role}
          isYou={false}
          zIndex={total - i}
          leaving={slot.phase === 'leaving'}
        />
      ))}

      {total > MAX && (
        <div style={{
          width: 28, height: 28, borderRadius: '50%',
          background: t.surface3, border: `2px solid ${t.surface1}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 10, fontWeight: 600, color: t.textMuted,
          marginLeft: -8, fontFamily: t.font,
        }}>
          +{total - MAX}
        </div>
      )}
    </div>
  );
}
