// src/components/Toggle.jsx
import { t } from '../tokens';

const SIZES = {
  sm: { trackW: 36, trackH: 20, thumbSize: 16, offset: 2 },
  md: { trackW: 52, trackH: 28, thumbSize: 22, offset: 3 },
};

/**
 * Toggle
 *
 * checked  — boolean
 * onChange — (next: boolean) => void
 * disabled — boolean
 * size     — 'sm' | 'md'  (default: 'md')
 */
export default function Toggle({ checked = false, onChange, disabled = false, size = 'md' }) {
  const s = SIZES[size];
  const travel = s.trackW - s.thumbSize - s.offset * 2;

  return (
    <div
      role="switch"
      aria-checked={checked}
      onClick={disabled ? undefined : () => onChange(!checked)}
      style={{
        position: 'relative',
        width: s.trackW,
        height: s.trackH,
        borderRadius: s.trackH / 2,
        background: checked ? t.accent : t.surface3,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
        transition: `background 180ms ${t.ease}`,
      }}
    >
      <div style={{
        position: 'absolute',
        top: s.offset,
        left: s.offset,
        width: s.thumbSize,
        height: s.thumbSize,
        borderRadius: '50%',
        background: '#fff',
        boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
        transform: `translateX(${checked ? travel : 0}px)`,
        transition: `transform 180ms ${t.ease}`,
      }} />
    </div>
  );
}
