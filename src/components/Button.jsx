// src/components/Button.jsx
import { useState } from 'react';
import { t } from '../tokens';

const SIZES = {
  sm: { padding: '4px 4px',   iconPadding: '6px',  textPx: '5px', textPxTrail: '3px', iconSize: 14, fontSize: 12, borderRadius: t.r.md },
  md: { padding: '7px 6px',   iconPadding: '8px',  textPx: '7px', textPxTrail: '4px', iconSize: 16, fontSize: 13, borderRadius: t.r.lg },
  lg: { padding: '10px 9px',  iconPadding: '11px', textPx: '8px', textPxTrail: '4px', iconSize: 18, fontSize: 14, borderRadius: t.r.xl },
};

const variants = (hov) => ({
  primary:   { bg: hov ? t.accentHover : t.accent,       color: t.btnPrimaryText,           border: 'transparent',                        shadow: 'none' },
  secondary: { bg: hov ? t.surface4    : t.surface3,     color: t.textSub,                  border: 'transparent',                        shadow: 'none' },
  ghost:     { bg: hov ? t.surface3    : 'transparent',  color: hov ? t.text : t.textSub,   border: 'transparent',                        shadow: 'none' },
  danger:    { bg: hov ? '#e53e3e'     : t.surface3,     color: hov ? '#fff' : '#f56565',   border: 'transparent',                        shadow: 'none' },
});

/**
 * Button
 *
 * variant     — 'primary' | 'secondary' | 'ghost' | 'danger'  (default: 'primary')
 * size        — 'sm' | 'md' | 'lg'                            (default: 'md')
 * leadingIcon — Phosphor icon component
 * disabled    — boolean
 * busy        — boolean  shows spinner, disables interaction
 * type        — 'button' | 'submit' | 'reset'  (default: 'button')
 * onClick     — () => void
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  busy = false,
  type = 'button',
  leadingIcon,
  onClick,
  style: styleProp,
}) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);

  const isDisabled = disabled || busy;
  const s = SIZES[size];
  const v = variants(hov && !isDisabled)[variant];
  const LeadingIcon = leadingIcon;
  const iconOnly = !children && !!leadingIcon;

  return (
    <button
      type={type}
      onClick={isDisabled ? undefined : onClick}
      onMouseEnter={() => !isDisabled && setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => !isDisabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      disabled={isDisabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0,
        padding: iconOnly ? s.iconPadding : s.padding,
        background: v.bg,
        color: v.color,
        border: `1px solid ${v.border}`,
        borderRadius: s.borderRadius,
        fontSize: s.fontSize,
        fontWeight: 500,
        fontFamily: t.font,
        lineHeight: 1,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        opacity: isDisabled ? 0.4 : 1,
        boxShadow: isDisabled ? 'none' : v.shadow,
        transform: pressed && !isDisabled ? 'scale(0.99)' : 'scale(1)',
        transition: t.trans,
        whiteSpace: 'nowrap',
        userSelect: 'none',
        ...styleProp,
      }}
    >
      {busy && <Spinner size={s.iconSize} />}
      {!busy && LeadingIcon && <LeadingIcon size={s.iconSize} weight="bold" />}
      {!iconOnly && <span style={{ padding: (busy || LeadingIcon) ? `0 ${s.textPxTrail} 0 ${s.textPx}` : `0 ${s.textPx}` }}>{children}</span>}
    </button>
  );
}

function Spinner({ size = 16 }) {
  return (
    <>
      <style>{`@keyframes btn-spin { to { transform: rotate(360deg); } }`}</style>
      <span style={{
        width: size, height: size, borderRadius: '50%',
        border: '1.5px solid currentColor',
        borderTopColor: 'transparent',
        display: 'inline-block',
        animation: 'btn-spin 0.7s linear infinite',
        opacity: 0.6,
        flexShrink: 0,
      }} />
    </>
  );
}
