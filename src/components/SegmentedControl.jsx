// src/components/SegmentedControl.jsx
import { useRef, useLayoutEffect, useState } from 'react';
import { t } from '../tokens';

/**
 * SegmentedControl
 *
 * options  — [{ value, label, dot? }]
 * value    — currently selected value
 * onChange — (value: string) => void
 */
export default function SegmentedControl({ options, value, onChange }) {
  const buttonRefs = useRef([]);
  const [pill, setPill] = useState({ left: 3, width: 0 });
  const mounted = useRef(false);
  const activeIdx = options.findIndex(o => o.value === value);

  useLayoutEffect(() => {
    const btn = buttonRefs.current[activeIdx];
    if (!btn) return;
    setPill({ left: btn.offsetLeft, width: btn.offsetWidth });
    mounted.current = true;
  }, [activeIdx]);

  return (
    <div style={{
      position: 'relative',
      display: 'inline-flex',
      background: t.surface2,
      border: `1px solid ${t.border}`,
      borderRadius: 10,
      padding: 3,
      gap: 2,
    }}>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 3,
          bottom: 3,
          left: pill.left,
          width: pill.width,
          background: 'var(--seg-pill)',
          borderRadius: 7,
          border: `1px solid ${t.borderHover}`,
          boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
          transition: mounted.current
            ? `left 200ms ${t.ease}, width 200ms ${t.ease}`
            : 'none',
          pointerEvents: 'none',
        }}
      />

      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={el => { buttonRefs.current[i] = el; }}
            onClick={() => onChange(opt.value)}
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              background: 'transparent',
              border: 'none',
              borderRadius: 7,
              cursor: 'pointer',
              fontFamily: t.font,
              fontSize: 12,
              fontWeight: active ? 600 : 500,
              color: active ? t.text : t.textMuted,
              transition: 'color 150ms ease',
              whiteSpace: 'nowrap',
            }}
          >
            {opt.dot && (
              <span style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                flexShrink: 0,
                background: opt.dot,
              }} />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
