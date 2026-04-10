import { useState, useEffect, useCallback } from 'react';
import { t } from '../tokens';

/**
 * Reusable confirmation dialog with enter/exit animations.
 * Renders as a fixed-position overlay — caller decides whether to portal.
 *
 * onConfirm / onCancel are called after the exit animation (~210 ms).
 * The parent should unmount the dialog inside those callbacks.
 */
export default function ConfirmDialog({
  icon,
  iconBg       = 'rgba(255,255,255,0.06)',
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  confirmColor = '#e05454',
  onConfirm,
  onCancel,
  loading      = false,
}) {
  const [phase, setPhase] = useState('in');

  const close = useCallback((cb) => {
    setPhase('out');
    setTimeout(cb, 210);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (loading) return;
      if (e.key === 'Escape') close(onCancel);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close, onCancel, loading]);

  const isOut = phase === 'out';

  return (
    <>
      <style>{`
        @keyframes dlgBdIn    { from { opacity: 0 }                                          to { opacity: 1 } }
        @keyframes dlgBdOut   { from { opacity: 1 }                                          to { opacity: 0 } }
        @keyframes dlgCardIn  { from { opacity: 0; transform: scale(0.93) translateY(8px) }  to { opacity: 1; transform: scale(1) translateY(0) } }
        @keyframes dlgCardOut { from { opacity: 1; transform: scale(1) translateY(0) }       to { opacity: 0; transform: scale(0.97) translateY(4px) } }
      `}</style>

      {/* Backdrop */}
      <div
        onClick={() => { if (!loading) close(onCancel); }}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          animation: isOut ? 'dlgBdOut 210ms ease-out forwards' : 'dlgBdIn 250ms ease-out forwards',
        }}
      >
        {/* Card */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            background: 'rgba(22,22,22,0.96)',
            border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: 18,
            backdropFilter: 'blur(28px)', WebkitBackdropFilter: 'blur(28px)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07), 0 32px 100px rgba(0,0,0,0.9)',
            padding: '28px 28px 24px',
            width: 340,
            display: 'flex', flexDirection: 'column', gap: 20,
            animation: isOut
              ? 'dlgCardOut 210ms ease-out forwards'
              : 'dlgCardIn  280ms cubic-bezier(0.32,0.72,0,1) forwards',
          }}
        >
          {/* Icon circle */}
          <div style={{
            width: 44, height: 44, borderRadius: '50%',
            background: iconBg,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}>
            {icon}
          </div>

          {/* Text */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: t.text, fontFamily: t.font }}>
              {title}
            </span>
            {description && (
              <span style={{ fontSize: 13, color: t.textMuted, fontFamily: t.font, lineHeight: 1.55 }}>
                {description}
              </span>
            )}
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <DlgBtn variant="ghost" onClick={() => close(onCancel)} disabled={loading}>
              {cancelLabel}
            </DlgBtn>
            <DlgBtn
              color={confirmColor}
              onClick={() => close(onConfirm)}
              disabled={loading}
              loading={loading}
            >
              {confirmLabel}
            </DlgBtn>
          </div>
        </div>
      </div>
    </>
  );
}

function DlgBtn({ children, onClick, disabled, variant, color, loading }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const isGhost = variant === 'ghost';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px', borderRadius: t.r.md,
        background: isGhost ? (hov ? t.surface3 : t.surface2) : color,
        border: isGhost ? `1px solid ${t.border}` : 'none',
        color: isGhost ? t.text : '#fff',
        fontSize: 13, fontWeight: isGhost ? 500 : 600,
        fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled && !isGhost ? 0.65 : 1,
        filter: !isGhost && hov && !disabled ? 'brightness(1.12)' : 'none',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {loading ? '…' : children}
    </button>
  );
}
