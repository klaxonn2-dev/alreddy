// src/components/SlideEditorShell.jsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { injectFills } from '../lib/injectFills';
import { t } from '../tokens';

const SLIDE_W = 1280;
const SLIDE_H = 720;

// Compute scale so 1280×720 slide content fits the canvas area.
// Layout: topbar 48px, filmstrip 72px, right panel 280px, canvas padding 32px each side.
function computeSlideScale() {
  const topbar = 48, filmstrip = 72, rightPanel = 280, pad = 64;
  const availW = window.innerWidth  - filmstrip - rightPanel - pad;
  const availH = window.innerHeight - topbar - pad;
  const containerW = Math.min(960, availW, availH * 16 / 9);
  return containerW / SLIDE_W;
}

/**
 * Shared layout for template authoring and presentation filling.
 * Has no knowledge of roles — only layout.
 *
 * Props:
 *   sections        — array of template_sections rows (may have _filled: bool)
 *   activeSectionId — id of the currently selected section
 *   onSectionChange — (id: string) => void
 *   rightPanel      — JSX rendered in the right panel slot
 *   topbar          — JSX rendered in the topbar
 *   onAddSection    — () => void | undefined; if undefined, "+" button is hidden
 *   currentInputs   — { [key]: value } for the active section's canvas; defaults to {}
 */
export default function SlideEditorShell({
  sections,
  activeSectionId,
  onSectionChange,
  rightPanel,
  topbar,
  onAddSection,
  currentInputs = {},
}) {
  const activeSection = sections.find(s => s.id === activeSectionId) || sections[0] || null;
  const renderedHtml = activeSection?.slide_html
    ? injectFills(activeSection.slide_html, currentInputs)
    : '';

  const [scale, setScale] = useState(() => computeSlideScale());

  useEffect(() => {
    const onResize = () => setScale(computeSlideScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      background: t.bg, fontFamily: t.font, color: t.text, overflow: 'hidden',
    }}>
      {/* Topbar */}
      <div style={{
        height: 48, flexShrink: 0,
        background: t.bg, borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', padding: '0 16px', gap: 10,
      }}>
        {topbar}
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Filmstrip */}
        <div style={{
          width: 72, flexShrink: 0,
          background: t.bg, borderRight: `1px solid ${t.border}`,
          display: 'flex', flexDirection: 'column',
          padding: '10px 6px', gap: 6, overflowY: 'auto',
        }}>
          {sections.map((sec, idx) => {
            const isActive = sec.id === activeSectionId;
            const isEmpty = !sec.slide_html;
            return (
              <button
                key={sec.id}
                onClick={() => onSectionChange(sec.id)}
                title={sec.name}
                style={{
                  width: 60, height: 38, flexShrink: 0,
                  background: isActive ? t.accentDim : isEmpty ? 'transparent' : t.surface2,
                  border: isActive
                    ? `1.5px solid ${t.accent}`
                    : isEmpty
                    ? `1px dashed ${t.border}`
                    : `1px solid ${t.border}`,
                  borderRadius: t.r.md, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  position: 'relative', padding: 0,
                  boxShadow: isActive ? `0 0 0 1px ${t.accent}40` : 'none',
                  transition: t.trans,
                }}
              >
                <span style={{ fontSize: 10, fontWeight: 600, color: sec._filled ? '#4ade80' : isActive ? t.accent : t.textMuted }}>
                  {sec._filled ? '✓' : idx + 1}
                </span>
                {sec._filled && (
                  <span style={{
                    position: 'absolute', inset: 0, borderRadius: t.r.md,
                    border: '1.5px solid #2d5a2d', pointerEvents: 'none',
                  }} />
                )}
              </button>
            );
          })}

          {onAddSection && (
            <button
              onClick={onAddSection}
              title="Додати секцію"
              style={{
                width: 60, height: 28, flexShrink: 0,
                background: 'transparent', border: `1px dashed ${t.border}`,
                borderRadius: t.r.md, cursor: 'pointer',
                color: t.textMuted, fontSize: 18,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: t.trans,
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = t.accent; e.currentTarget.style.color = t.accent; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = t.border; e.currentTarget.style.color = t.textMuted; }}
            >
              +
            </button>
          )}
        </div>

        {/* Canvas */}
        <div style={{
          flex: 1, background: t.surface3,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 32, overflow: 'hidden',
        }}>
          <div style={{
            width: '100%', maxWidth: 960,
            aspectRatio: '16 / 9',
            background: '#090910', borderRadius: t.r.xl,
            border: `1px solid ${t.border}`,
            overflow: 'hidden',
            boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {renderedHtml ? (
              <div style={{ width: scale * SLIDE_W, height: scale * SLIDE_H, flexShrink: 0, overflow: 'hidden' }}>
                <iframe
                  sandbox=""
                  srcDoc={renderedHtml}
                  style={{
                    width: SLIDE_W, height: SLIDE_H,
                    border: 'none', display: 'block',
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                  }}
                  title="Slide preview"
                />
              </div>
            ) : (
              <p style={{ fontSize: 13, color: t.textMuted }}>Опиши слайд у чаті →</p>
            )}
          </div>
        </div>

        {/* Right panel slot */}
        <div style={{
          width: 280, flexShrink: 0,
          background: t.bg, borderLeft: `1px solid ${t.border}`,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          {rightPanel}
        </div>

      </div>
    </div>
  );
}

/** Topbar menu button for full-screen editor pages. */
export function EditorMenuButton({ backUrl }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '5px 10px',
          background: open ? t.surface3 : t.surface2,
          border: `1px solid ${t.border}`,
          borderRadius: t.r.md,
          cursor: 'pointer', fontFamily: t.font,
          fontSize: 12, fontWeight: 500, color: t.textSub,
          transition: t.trans,
        }}
      >
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" style={{ flexShrink: 0 }}>
          <path d="M1 1h12M1 5h12M1 9h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        Menu
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.xl, padding: 4,
          minWidth: 180, zIndex: 200,
          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
        }}>
          <MenuDropdownItem
            label="← Back to project"
            onClick={() => { navigate(backUrl); setOpen(false); }}
          />
        </div>
      )}
    </div>
  );
}

function MenuDropdownItem({ label, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '8px 12px',
        background: hov ? t.surface2 : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font,
        fontSize: 13, color: hov ? t.text : t.textSub,
        textAlign: 'left', transition: t.trans,
      }}
    >
      {label}
    </button>
  );
}
