// src/components/Radio.jsx
import { t } from '../tokens';

/**
 * Radio
 *
 * checked  — boolean
 * onChange — () => void
 * disabled — boolean
 */
export default function Radio({ checked = false, onChange, disabled = false }) {
  return (
    <div
      role="radio"
      aria-checked={checked}
      onClick={disabled ? undefined : onChange}
      style={{
        width: 18,
        height: 18,
        borderRadius: '50%',
        background: t.surface2,
        border: `1.5px solid ${checked ? t.accent : t.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
        transition: `border-color 150ms ${t.ease}`,
      }}
    >
      <div style={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: t.accent,
        transform: `scale(${checked ? 1 : 0})`,
        transition: `transform 150ms ${t.ease}`,
      }} />
    </div>
  );
}
