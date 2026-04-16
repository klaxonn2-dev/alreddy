import { useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../tokens';
import Button from './Button';
import DSInput from './Input';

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
          <DSInput value={typed} onChange={e => setTyped(e.target.value)} autoFocus spellCheck={false} />
        </label>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} disabled={!matches || busy} busy={busy}>
            {busy ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </div>
    </>,
    document.body
  );
}
