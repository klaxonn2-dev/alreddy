// src/components/Input.jsx
import { useState } from 'react';
import { t } from '../tokens';

/**
 * Input
 *
 * value       — string
 * onChange     — (e) => void
 * placeholder — string
 * error       — boolean
 * disabled    — boolean
 * type        — string (default: 'text')
 */
export default function Input({
  value,
  onChange,
  placeholder,
  error = false,
  disabled = false,
  type = 'text',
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

  return (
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
        padding: '8px 10px',
        background: disabled ? t.surface2 : t.surface2,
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
  );
}
