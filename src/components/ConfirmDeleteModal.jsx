import { useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../tokens';

/**
 * ConfirmDeleteModal
 * Props:
 *   title      — modal heading, e.g. "Delete project"
 *   name       — exact string user must type to confirm
 *   description — secondary explanation text
 *   busy       — show spinner on confirm button
 *   onConfirm  — called when name matches and user clicks Delete
 *   onClose    — called on cancel / backdrop click
 */
export default function ConfirmDeleteModal({ title, name, description, busy, onConfirm, onClose }) {
  const [typed, setTyped] = useState('');
  const matches = typed === name;

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.65)' }}
      />

      {/* Modal */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 101, width: 400,
        background: t.surface1, border: `1px solid #f5656533`,
        borderRadius: t.r['2xl'], padding: '28px 24px 24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        <div>
          <h3 style={{ fontSize: 17, fontWeight: 700, color: t.text, margin: '0 0 6px' }}>
            {title}
          </h3>
          {description && (
            <p style={{ fontSize: 13, color: t.textSub, margin: 0, lineHeight: 1.5 }}>
              {description}
            </p>
          )}
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12, color: t.textSub }}>
            Type <strong style={{ color: t.text, fontFamily: 'monospace' }}>{name}</strong> to confirm
          </span>
          <Input value={typed} onChange={setTyped} />
        </label>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <GhostBtn onClick={onClose} disabled={busy}>Cancel</GhostBtn>
          <DeleteBtn onClick={onConfirm} disabled={!matches || busy} busy={busy}>
            Delete
          </DeleteBtn>
        </div>
      </div>
    </>,
    document.body
  );
}

function Input({ value, onChange }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      autoFocus
      spellCheck={false}
      style={{
        background: t.surface2,
        border: `1px solid ${focused ? '#f56565' : t.border}`,
        borderRadius: t.r.md, padding: '9px 12px',
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        transition: t.trans,
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

function DeleteBtn({ children, onClick, disabled, busy }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px',
        background: disabled ? t.surface3 : hov ? '#c53030' : '#f56565',
        color: disabled ? t.textMuted : '#fff',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {busy ? 'Deleting…' : children}
    </button>
  );
}

function GhostBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px',
        background: hov ? t.surface2 : 'transparent',
        color: t.textSub,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
