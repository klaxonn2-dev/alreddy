import { useOthers, useSelf } from '../liveblocks.config';

const COLORS = ['#AB8CFF', '#F26845', '#D9F449', '#FF8ECA', '#5AC8F5'];

function Avatar({ name, avatar, isYou }) {
  const color = COLORS[(name || '').charCodeAt(0) % COLORS.length];
  const initials = (name || '?').charAt(0).toUpperCase();

  return (
    <div
      title={isYou ? `${name} (you)` : name}
      style={{
        width: 28, height: 28, borderRadius: '50%',
        background: color, border: `2px solid ${isYou ? '#fff' : '#1a1a1a'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 600, color: '#fff',
        marginLeft: -6, position: 'relative', overflow: 'hidden', flexShrink: 0,
        cursor: 'default',
      }}
    >
      {initials}
      {avatar && (
        <img
          src={avatar}
          alt=""
          onError={(e) => { e.target.style.display = 'none'; }}
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: 'cover', borderRadius: '50%',
          }}
        />
      )}
    </div>
  );
}

export default function PresenceBar() {
  const self = useSelf();
  const others = useOthers();
  const MAX = 5;

  return (
    <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 6 }}>
      {self && (
        <Avatar name={self.info?.name || 'You'} avatar={self.info?.avatar} isYou />
      )}
      {others.slice(0, MAX).map((other) => (
        <Avatar
          key={other.connectionId}
          name={other.info?.name || 'Someone'}
          avatar={other.info?.avatar}
          isYou={false}
        />
      ))}
      {others.length > MAX && (
        <div style={{
          width: 28, height: 28, borderRadius: '50%',
          background: 'rgba(255,255,255,0.08)', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          fontSize: 10, color: '#666', marginLeft: -6,
        }}>
          +{others.length - MAX}
        </div>
      )}
    </div>
  );
}
