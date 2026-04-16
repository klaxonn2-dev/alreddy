// src/components/Checkbox.jsx
import { useState } from 'react';
import { t } from '../tokens';

const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

/**
 * Checkbox
 *
 * checked       — boolean
 * onChange      — (next: boolean) => void
 * disabled      — boolean
 * indeterminate — boolean
 */
export default function Checkbox({ checked = false, onChange, disabled = false, indeterminate = false }) {
  const [pressed, setPressed] = useState(false);
  const on = checked || indeterminate;

  return (
    <div
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      onClick={disabled ? undefined : () => onChange(!checked)}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)}
      style={{
        width: 18,
        height: 18,
        borderRadius: t.r.sm,
        background: on ? t.accent : t.surface2,
        border: `1.5px solid ${on ? t.accent : t.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
        transform: pressed ? 'scale(0.88)' : 'scale(1)',
        transition: `background 150ms ${t.ease}, border-color 150ms ${t.ease}, transform 100ms ${t.ease}`,
      }}
    >
      <svg
        width="11" height="11" viewBox="0 0 10 10" fill="none"
        style={{
          transform: `scale(${on ? 1 : 0})`,
          transition: on
            ? `transform 200ms ${SPRING}`
            : `transform 100ms ${t.ease}`,
        }}
      >
        {indeterminate
          ? <line x1="2" y1="5" x2="8" y2="5" stroke="var(--btn-primary-text)" strokeWidth="1.8" strokeLinecap="round" />
          : <polyline points="1.5,5 4,7.5 8.5,2" fill="none" stroke="var(--btn-primary-text)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        }
      </svg>
    </div>
  );
}
