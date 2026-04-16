// src/components/Input.jsx
import { useState } from 'react';
import { t } from '../tokens';

/**
 * Input
 *
 * value        — string
 * onChange      — (e) => void
 * placeholder  — string
 * leadingIcon  — Phosphor icon component (e.g. MagnifyingGlass)
 * error        — boolean
 * disabled     — boolean
 * type         — string (default: 'text')
 */
export default function Input({
  value,
  onChange,
  placeholder,
  leadingIcon,
  error = false,
  disabled = false,
  type = 'text',
  style: containerStyle,
  ...rest
}) {
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? '#f56565'
    : focused
      ? t.accent
      : t.border;

  const shadow = error && focused
    ? '0 0 0 3px rgba(245,101,101,0.15)'
    : !error && focused
      ? `0 0 0 3px ${t.accentAlpha10}`
      : 'none';

  const iconColor = error ? '#f56565' : focused ? t.textSub : t.textMuted;

  const LeadingIcon = leadingIcon;

  return (
    <div style={{ position: 'relative', width: '100%', ...containerStyle }}>
      {LeadingIcon && (
        <LeadingIcon
          size={16}
          weight="bold"
          color={iconColor}
          style={{
            position: 'absolute',
            left: 10,
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            transition: t.trans,
          }}
        />
      )}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          width: '100%',
          padding: LeadingIcon ? '8px 10px 8px 34px' : '8px 10px',
          background: t.surface2,
          border: `1px solid ${borderColor}`,
          borderRadius: t.r.md,
          fontSize: 13,
          fontFamily: t.font,
          color: disabled ? t.textMuted : t.text,
          outline: 'none',
          cursor: disabled ? 'not-allowed' : 'text',
          opacity: disabled ? 0.5 : 1,
          boxShadow: shadow,
          transition: t.trans,
        }}
        {...rest}
      />
    </div>
  );
}
