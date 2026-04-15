// src/components/SkillsPanel.jsx
import { useEffect } from 'react';
import { t } from '../tokens';
import SkillsManager from './SkillsManager';

// orgId, projectId, presentationId: UUIDs
// onClose: () => void
export default function SkillsPanel({ orgId, projectId, presentationId, onClose }) {
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dedupedLevels = [
    { level: 'org',     ownerId: orgId,     label: 'Org',     editable: false },
    { level: 'project', ownerId: projectId, label: 'Project', editable: !presentationId },
    ...(presentationId
      ? [{ level: 'presentation', ownerId: presentationId, label: 'Presentation', editable: true }]
      : []
    ),
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.3)' }}
      />
      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 360, zIndex: 301,
        background: t.bg, borderLeft: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: `1px solid ${t.border}`, flexShrink: 0,
        }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0, fontFamily: t.font }}>
            Skills
          </p>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: t.textMuted, display: 'flex', alignItems: 'center',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
        <div style={{ padding: '20px', flex: 1 }}>
          <SkillsManager
            levels={dedupedLevels}
            defaultLevel={presentationId ? 'presentation' : 'project'}
          />
        </div>
      </div>
    </>
  );
}
