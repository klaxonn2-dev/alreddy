// src/components/Button.jsx
import { useState } from 'react';
import { t } from '../tokens';

const SIZES = {
  sm: { padding: '4px 6px',   textPx: '5px', iconSize: 14, fontSize: 12, borderRadius: t.r.md },
  md: { padding: '7px 8px',   textPx: '7px', iconSize: 16, fontSize: 13, borderRadius: t.r.lg },
  lg: { padding: '10px 11px', textPx: '8px', iconSize: 18, fontSize: 14, borderRadius: t.r.xl },
};

const variants = (hov) => ({
  primary:   { bg: hov ? t.accentHover : t.accent,       color: t.btnPrimaryText, border: 'transparent' },
  secondary: { bg: hov ? t.surface3    : t.surface2,     color: t.textSub,        border: t.border      },
  ghost:     { bg: hov ? t.surface2    : 'transparent',  color: t.textSub,        border: 'transparent' },
  danger:    { bg: hov ? t.surface3    : t.surface2,     color: '#f56565',        border: t.border      },
});

/**
 * Button
 *
 * variant     — 'primary' | 'secondary' | 'ghost' | 'danger'  (default: 'primary')
 * size        — 'sm' | 'md' | 'lg'                            (default: 'md')
 * leadingIcon — Phosphor icon component
 * disabled    — boolean
 * onClick     — () => void
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  leadingIcon,
  onClick,
}) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);

  const s = SIZES[size];
  const v = variants(hov && !disabled)[variant];
  const LeadingIcon = leadingIcon;

  return (
    <button
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0,
        padding: s.padding,
        background: v.bg,
        color: v.color,
        border: `1px solid ${v.border}`,
        borderRadius: s.borderRadius,
        fontSize: s.fontSize,
        fontWeight: 500,
        fontFamily: t.font,
        lineHeight: 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        transform: pressed && !disabled ? 'scale(0.98)' : 'scale(1)',
        transition: t.trans,
        whiteSpace: 'nowrap',
        userSelect: 'none',
      }}
    >
      {LeadingIcon && <LeadingIcon size={s.iconSize} weight="bold" />}
      <span style={{ padding: `0 ${s.textPx}` }}>{children}</span>
    </button>
  );
}
