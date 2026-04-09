import { useOthers } from '../liveblocks.config';

const COLORS = ['#AB8CFF', '#F26845', '#D9F449', '#FF8ECA', '#5AC8F5'];

export default function CursorOverlay() {
  const others = useOthers();

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {others.map((other) => {
        const cursor = other.presence?.cursor;
        if (!cursor) return null;
        const name = other.info?.name || 'Someone';
        const color = COLORS[name.charCodeAt(0) % COLORS.length];

        return (
          <div
            key={other.connectionId}
            style={{
              position: 'absolute',
              left: `${cursor.x * 100}%`,
              top: `${cursor.y * 100}%`,
              transform: 'translate(-2px, -2px)',
              pointerEvents: 'none',
            }}
          >
            <div style={{
              width: 10, height: 10, borderRadius: '50%',
              background: color, border: '2px solid #fff',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.4)',
            }} />
            <div style={{
              marginTop: 4, marginLeft: 6, background: color, color: '#fff',
              fontSize: 11, padding: '2px 6px', borderRadius: 4,
              whiteSpace: 'nowrap', fontWeight: 500,
            }}>
              {name.split(' ')[0]}
            </div>
          </div>
        );
      })}
    </div>
  );
}
