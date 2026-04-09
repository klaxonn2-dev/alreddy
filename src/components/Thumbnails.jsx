export default function Thumbnails({ slideCount, activeSlide, onSelect }) {
  return (
    <div style={{
      width: 180, background: '#1a1a1a', overflowY: 'auto', flexShrink: 0,
      display: 'flex', flexDirection: 'column', gap: 4, padding: 8,
      borderRight: '1px solid #2a2a2a',
    }}>
      {Array.from({ length: slideCount }, (_, i) => (
        <div
          key={i}
          onClick={() => onSelect(i)}
          style={{
            padding: '8px 12px', borderRadius: 6, cursor: 'pointer',
            background: i === activeSlide ? '#2a2a2a' : 'transparent',
            color: i === activeSlide ? '#fff' : '#666',
            fontSize: 13, userSelect: 'none',
            borderLeft: i === activeSlide ? '2px solid #AB8CFF' : '2px solid transparent',
          }}
        >
          {i + 1}
        </div>
      ))}
    </div>
  );
}
