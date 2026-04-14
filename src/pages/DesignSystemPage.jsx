// src/pages/DesignSystemPage.jsx
import { useState, useRef, useLayoutEffect } from 'react';
import { t, accentColors } from '../tokens';
import { useTheme } from '../context/ThemeContext';

/* ─── data ─────────────────────────────────────────── */

const GROUPS = [
  {
    label: 'Backgrounds',
    tokens: [
      { name: 'bg',          css: '--bg',        note: 'page background' },
      { name: 'surface1',    css: '--surface1',  note: 'cards, panels' },
      { name: 'surface2',    css: '--surface2',  note: 'inputs, rows' },
      { name: 'surface3',    css: '--surface3',  note: 'hover states' },
      { name: 'cardHover',   css: '--card-hover',note: 'card hover' },
      { name: 'viewerBg',    css: '--viewer-bg', note: 'slide canvas' },
    ],
  },
  {
    label: 'Borders',
    tokens: [
      { name: 'border',      css: '--border',       note: 'default' },
      { name: 'borderHover', css: '--border-hover', note: 'interactive' },
    ],
  },
  {
    label: 'Accent',
    tokens: [
      { name: 'accent',        css: '--accent',        note: 'primary action' },
      { name: 'accentHover',   css: '--accent-hover',  note: 'button hover' },
      { name: 'accentDim',     css: '--accent-dim',    note: '12% alpha', alpha: true },
      { name: 'accentAlpha10', css: '--accent-alpha-10', note: '10% alpha', alpha: true },
      { name: 'accentAlpha20', css: '--accent-alpha-20', note: '20% alpha', alpha: true },
      { name: 'accentAlpha40', css: '--accent-alpha-40', note: '40% alpha', alpha: true },
    ],
  },
  {
    label: 'Text',
    tokens: [
      { name: 'text',           css: '--text',             note: 'primary' },
      { name: 'textSub',        css: '--text-sub',         note: 'secondary' },
      { name: 'textMuted',      css: '--text-muted',       note: 'placeholder, labels' },
      { name: 'btnPrimaryText', css: '--btn-primary-text', note: 'on accent bg' },
    ],
  },
];

const RADII = [
  { name: 'sm',  value: '5px' },
  { name: 'md',  value: '8px' },
  { name: 'lg',  value: '10px' },
  { name: 'xl',  value: '12px' },
  { name: '2xl', value: '16px' },
];

const TYPE_SCALE = [
  { label: 'Display',   size: '28px', weight: 700, ls: '-0.03em', sample: 'Display heading' },
  { label: 'Heading',   size: '22px', weight: 700, ls: '-0.02em', sample: 'Section heading' },
  { label: 'Subhead',   size: '16px', weight: 600, ls: 'normal',  sample: 'Card title' },
  { label: 'Body',      size: '14px', weight: 500, ls: 'normal',  sample: 'Body default text' },
  { label: 'Secondary', size: '13px', weight: 400, ls: 'normal',  sample: 'Secondary text',    dim: true },
  { label: 'Caption',   size: '12px', weight: 500, ls: 'normal',  sample: 'Caption / label',   muted: true },
  { label: 'Overline',  size: '10px', weight: 700, ls: '0.1em',   sample: 'OVERLINE LABEL',    upper: true, muted: true },
];

/* ─── sub-components ────────────────────────────────── */

function Swatch({ token }) {
  return (
    <div style={{
      borderRadius: 12,
      overflow: 'hidden',
      border: `1px solid ${t.border}`,
    }}>
      {/* color block — uses CSS var directly, responds to theme */}
      <div style={{ position: 'relative', height: 56 }}>
        {token.alpha && (
          <div style={{
            position: 'absolute', inset: 0,
            backgroundImage:
              'linear-gradient(45deg,var(--surface3) 25%,transparent 25%),' +
              'linear-gradient(-45deg,var(--surface3) 25%,transparent 25%),' +
              'linear-gradient(45deg,transparent 75%,var(--surface3) 75%),' +
              'linear-gradient(-45deg,transparent 75%,var(--surface3) 75%)',
            backgroundSize: '10px 10px',
            backgroundPosition: '0 0,0 5px,5px -5px,-5px 0',
          }} />
        )}
        <div style={{
          position: 'absolute', inset: 0,
          background: `var(${token.css})`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {token.name === 'text' && (
            <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)' }}>Aa</span>
          )}
          {token.name === 'textSub' && (
            <span style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-sub)' }}>Aa</span>
          )}
          {token.name === 'textMuted' && (
            <span style={{ fontSize: 20, fontWeight: 500, color: 'var(--text-muted)' }}>Aa</span>
          )}
          {token.name === 'btnPrimaryText' && (
            <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--btn-primary-text)' }}>Aa</span>
          )}
        </div>
      </div>
      <div style={{ padding: '7px 10px 9px', background: t.surface1 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: t.text, marginBottom: 2 }}>
          {token.name}
        </div>
        <div style={{ fontSize: 10, color: t.textMuted, fontFamily: 'monospace' }}>
          {token.css}
        </div>
        <div style={{ fontSize: 10, color: t.textMuted, marginTop: 1 }}>
          {token.note}
        </div>
      </div>
    </div>
  );
}

function Section({ label, children }) {
  return (
    <div style={{ marginBottom: 44 }}>
      <div style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.12em', color: t.textMuted,
        marginBottom: 14,
      }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function Divider() {
  return <div style={{ height: 1, background: t.border, margin: '40px 0' }} />;
}

/* ─── page ──────────────────────────────────────────── */

export default function DesignSystemPage() {
  const { theme, setTheme, scheme, setScheme } = useTheme();

  return (
    <div style={{ display: 'flex', flex: 1, width: '100%', height: '100%', fontFamily: t.font, overflow: 'hidden' }}>

      {/* ── Left: token reference ── */}
      <div style={{ flex: '0 0 50%', overflowY: 'auto', padding: '40px 80px 80px', minWidth: 0 }}>
      <div>

        {/* Header */}
        <div style={{ marginBottom: 48 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 6px',
          }}>
            Development
          </p>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <h1 style={{
              fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em',
              color: t.text, margin: 0,
            }}>
              Design System
            </h1>
            {/* Switchers */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
              <SegmentedControl
                options={[
                  { value: 'auto',  label: 'System' },
                  { value: 'dark',  label: 'Dark' },
                  { value: 'light', label: 'Light' },
                ]}
                value={theme}
                onChange={setTheme}
              />
              <SegmentedControl
                options={[
                  { value: 'color',   label: 'Vivid',   dot: '#f06840' },
                  { value: 'neutral', label: 'Neutral', dot: t.text },
                ]}
                value={scheme}
                onChange={setScheme}
              />
            </div>
          </div>
          <p style={{ fontSize: 13, color: t.textMuted, marginTop: 8 }}>
            Tokens: <code style={{ fontFamily: 'monospace', color: t.accent }}>index.html :root</code> · <code style={{ fontFamily: 'monospace', color: t.accent }}>src/tokens.js</code>
          </p>
        </div>

        {/* Color token groups */}
        {GROUPS.map(group => (
          <Section key={group.label} label={group.label}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
              gap: 10,
            }}>
              {group.tokens.map(token => (
                <Swatch key={token.name} token={token} />
              ))}
            </div>
          </Section>
        ))}

        <Divider />

        {/* Accent palette */}
        <Section label="Accent palette (per-project)">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 10 }}>
            {Object.entries(accentColors).map(([name, hex]) => (
              <div key={name} style={{ borderRadius: 12, overflow: 'hidden', border: `1px solid ${t.border}` }}>
                <div style={{ height: 72, background: hex }} />
                <div style={{ padding: '7px 10px 9px', background: t.surface1 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: t.text }}>{name}</div>
                  <div style={{ fontSize: 10, color: t.textMuted, fontFamily: 'monospace' }}>{hex}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Divider />

        {/* Border radius */}
        <Section label="Border radius">
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            {RADII.map(r => (
              <div key={r.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 64, height: 64,
                  background: t.surface2,
                  border: `1px solid ${t.border}`,
                  borderRadius: r.value,
                }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: t.textSub }}>r.{r.name}</div>
                  <div style={{ fontSize: 10, color: t.accent, fontFamily: 'monospace' }}>{r.value}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Divider />

        {/* Typography */}
        <Section label="Typography — Outfit">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {TYPE_SCALE.map(row => (
              <div key={row.label} style={{
                display: 'flex', alignItems: 'baseline', gap: 20,
                padding: '12px 16px',
                background: t.surface1,
                border: `1px solid ${t.border}`,
                borderRadius: 10,
              }}>
                <div style={{
                  fontSize: 10, fontFamily: 'monospace', color: t.textMuted,
                  minWidth: 130, flexShrink: 0, lineHeight: 1.5,
                }}>
                  {row.label}<br />
                  {row.weight} · {row.size}
                </div>
                <span style={{
                  fontSize: row.size,
                  fontWeight: row.weight,
                  letterSpacing: row.ls,
                  textTransform: row.upper ? 'uppercase' : 'none',
                  color: row.muted ? t.textMuted : row.dim ? t.textSub : t.text,
                  lineHeight: 1,
                }}>
                  {row.sample}
                </span>
              </div>
            ))}
          </div>
        </Section>

        <Divider />

        {/* Motion */}
        <Section label="Motion">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <EaseCard
              name="ease"
              value="cubic-bezier(0.32, 0.72, 0, 1)"
              desc="Default for all interactions"
            />
            <div style={{
              padding: '14px 18px',
              background: t.surface1,
              border: `1px solid ${t.border}`,
              borderRadius: 12,
            }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: t.text, marginBottom: 6 }}>trans (shorthand)</div>
              <div style={{
                fontSize: 11, fontFamily: 'monospace', color: t.textMuted,
                lineHeight: 1.7, wordBreak: 'break-all',
              }}>
                background 200ms · color 200ms · border-color 200ms<br />
                filter 200ms · box-shadow 200ms · transform 160ms<br />
                <span style={{ color: t.textMuted }}>all: cubic-bezier(0.32, 0.72, 0, 1)</span>
              </div>
            </div>
          </div>
        </Section>

      </div>
      </div>

      <div style={{
        flex: '0 0 50%',
        borderLeft: `1px solid ${t.border}`,
        overflowY: 'auto',
        background: t.bg,
      }}>
        <UIPreview />
      </div>

    </div>
  );
}

function EaseCard({ name, value, desc }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 20,
      padding: '14px 18px',
      background: t.surface1,
      border: `1px solid ${t.border}`,
      borderRadius: 12,
    }}>
      <EaseDemo />
      <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: t.text, marginBottom: 3 }}>{name}</div>
        <div style={{ fontSize: 11, fontFamily: 'monospace', color: t.textMuted }}>{value}</div>
        <div style={{ fontSize: 11, color: t.textMuted, marginTop: 2 }}>{desc}</div>
      </div>
    </div>
  );
}

function EaseDemo() {
  const [playing, setPlaying] = useState(false);
  return (
    <div
      style={{ width: 80, flexShrink: 0, height: 36, position: 'relative', cursor: 'pointer' }}
      onClick={() => { setPlaying(false); requestAnimationFrame(() => setPlaying(true)); }}
      title="Click to play"
    >
      <div style={{
        position: 'absolute', top: '50%', transform: 'translateY(-50%)',
        width: 36, height: 36, borderRadius: 8,
        background: t.accent,
        animation: playing ? 'easeDemo 600ms cubic-bezier(0.32,0.72,0,1) both' : 'none',
      }} />
      <style>{`
        @keyframes easeDemo {
          0%   { transform: translateY(-50%) translateX(0) scale(1); }
          50%  { transform: translateY(-50%) translateX(36px) scale(0.88); }
          100% { transform: translateY(-50%) translateX(0) scale(1); }
        }
      `}</style>
    </div>
  );
}

function SegmentedControl({ options, value, onChange }) {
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
          boxShadow: '0 1px 3px rgba(0,0,0,0.22)',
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
              transition: `color 150ms ease`,
              whiteSpace: 'nowrap',
            }}
          >
            {opt.dot && (
              <span style={{
                width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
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

/* ─────────────────────────────────────────────────
   UI PREVIEW — right panel
───────────────────────────────────────────────── */

function PreviewLabel({ children }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 700, color: t.textMuted,
      textTransform: 'uppercase', letterSpacing: '0.1em',
      marginBottom: 10,
    }}>{children}</div>
  );
}

function PreviewSection({ label, children, noBorder }) {
  return (
    <div style={{
      paddingBottom: 24,
      borderBottom: noBorder ? 'none' : `1px solid ${t.border}`,
      marginBottom: 24,
    }}>
      <PreviewLabel>{label}</PreviewLabel>
      {children}
    </div>
  );
}

/* -- Buttons -- */
function Btn({ children, variant = 'primary', onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);

  const styles = {
    primary:   { bg: hov ? t.accentHover : t.accent, color: t.btnPrimaryText, border: 'transparent' },
    secondary: { bg: hov ? t.surface3 : t.surface2,  color: t.textSub,        border: t.border },
    ghost:     { bg: hov ? t.surface2 : 'transparent', color: t.textMuted,    border: 'transparent' },
    danger:    { bg: hov ? 'rgba(245,101,101,0.14)' : 'transparent', color: '#f56565', border: 'transparent' },
  }[variant];

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '7px 14px',
        background: styles.bg,
        color: styles.color,
        border: `1px solid ${styles.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        whiteSpace: 'nowrap',
      }}
    >{children}</button>
  );
}

/* -- Input -- */
function PreviewInput({ placeholder, label }) {
  const [focused, setFocused] = useState(false);
  const [val, setVal] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {label && <label style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>{label}</label>}
      <input
        placeholder={placeholder}
        value={val}
        onChange={e => setVal(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          width: '100%', padding: '8px 10px',
          background: t.surface2,
          border: `1px solid ${focused ? t.accent : t.border}`,
          borderRadius: t.r.md,
          fontSize: 13, color: t.text, fontFamily: t.font,
          outline: 'none', transition: t.trans,
          boxShadow: focused ? `0 0 0 3px ${t.accentAlpha10}` : 'none',
        }}
      />
    </div>
  );
}

/* -- Card -- */
function PreviewCard({ title, meta, color, active }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: hov ? t.cardHover : t.surface1,
        border: `1px solid ${active ? t.accent : hov ? t.borderHover : t.border}`,
        borderRadius: t.r.xl,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: t.trans,
        boxShadow: hov ? '0 4px 16px rgba(0,0,0,0.12)' : 'none',
      }}
    >
      {/* Slide thumbnail */}
      <div style={{
        height: 80, background: t.surface3,
        borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{
          width: 6, height: '100%',
          position: 'absolute', left: 0, top: 0,
          background: color,
        }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '0 20px', width: '100%' }}>
          <div style={{ height: 7, width: '60%', background: t.border, borderRadius: 3, marginLeft: 14 }} />
          <div style={{ height: 5, width: '40%', background: t.surface2, borderRadius: 3, marginLeft: 14 }} />
          <div style={{ height: 5, width: '50%', background: t.surface2, borderRadius: 3, marginLeft: 14 }} />
        </div>
      </div>
      <div style={{ padding: '10px 12px' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: t.text, marginBottom: 3 }}>{title}</div>
        <div style={{ fontSize: 11, color: t.textMuted }}>{meta}</div>
      </div>
    </div>
  );
}

/* -- Avatar -- */
function Avatar({ initials, color }) {
  return (
    <div style={{
      width: 28, height: 28, borderRadius: '50%',
      background: color ?? t.surface3,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 10, fontWeight: 700, color: t.textMuted,
      flexShrink: 0,
    }}>{initials}</div>
  );
}

/* -- Role badge -- */
function RoleBadge({ role }) {
  const colors = {
    Owner:  { bg: t.accentDim,              color: t.accent },
    Editor: { bg: 'rgba(96,160,200,0.12)',   color: '#60a0c8' },
    Viewer: { bg: t.surface3,               color: t.textMuted },
  };
  const c = colors[role] ?? colors.Viewer;
  return (
    <span style={{
      padding: '2px 7px', borderRadius: 20,
      background: c.bg, color: c.color,
      fontSize: 10, fontWeight: 600,
    }}>{role}</span>
  );
}

/* -- Status tag -- */
function Tag({ label, color, bg }) {
  return (
    <span style={{
      padding: '3px 9px', borderRadius: 20,
      background: bg, color,
      fontSize: 11, fontWeight: 600,
      whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

/* -- The full preview -- */
function UIPreview() {
  return (
    <div style={{ padding: '40px 80px 80px', fontFamily: t.font }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 }}>
          Component Preview
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, color: t.text, letterSpacing: '-0.02em' }}>
          Built on tokens
        </div>
        <div style={{ fontSize: 12, color: t.textMuted, marginTop: 3, lineHeight: 1.5 }}>
          All states update live when switching theme or scheme.
        </div>
      </div>

      {/* Buttons */}
      <PreviewSection label="Buttons">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Btn variant="primary">Create</Btn>
          <Btn variant="secondary">Edit</Btn>
          <Btn variant="ghost">Cancel</Btn>
          <Btn variant="danger">Delete</Btn>
        </div>
      </PreviewSection>

      {/* Cards */}
      <PreviewSection label="Cards">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <PreviewCard title="Q2 Pitch" meta="4 slides · 3 members" color={t.accent} active />
          <PreviewCard title="Onboarding" meta="7 slides · 1 member" color="#5aa8f5" />
        </div>
      </PreviewSection>

      {/* Form */}
      <PreviewSection label="Form">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <PreviewInput label="Project name" placeholder="e.g. Q2 Sales Deck" />
          <PreviewInput label="Invite by email" placeholder="name@company.com" />
        </div>
      </PreviewSection>

      {/* Team */}
      <PreviewSection label="Team">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {[
            { initials: 'AW', name: 'Alex Wren',   role: 'Owner',  color: t.accentDim },
            { initials: 'MK', name: 'Maria Koval',  role: 'Editor', color: 'rgba(90,168,245,0.15)' },
            { initials: 'OS', name: 'Oleh Senko',   role: 'Viewer', color: t.surface3 },
          ].map(m => (
            <div key={m.name} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '7px 8px', borderRadius: t.r.lg,
              transition: t.trans,
            }}
              onMouseEnter={e => e.currentTarget.style.background = t.surface2}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <Avatar initials={m.initials} color={m.color} />
              <span style={{ flex: 1, fontSize: 13, fontWeight: 500, color: t.text }}>{m.name}</span>
              <RoleBadge role={m.role} />
            </div>
          ))}
        </div>
      </PreviewSection>

      {/* Status tags */}
      <PreviewSection label="Status">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Tag label="Active"    color={t.accent}   bg={t.accentDim} />
          <Tag label="Draft"     color={t.textMuted} bg={t.surface2} />
          <Tag label="Archived"  color={t.textMuted} bg={t.surface2} />
          <Tag label="Shared"    color="#5aa8f5"    bg="rgba(90,168,245,0.12)" />
          <Tag label="New"       color="#4ade80"    bg="rgba(74,222,128,0.12)" />
        </div>
      </PreviewSection>

      {/* Mini dialog */}
      <PreviewSection label="Dialog" noBorder>
        <div style={{
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: '20px 20px 16px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
        }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: t.text, marginBottom: 6 }}>
            Delete presentation?
          </div>
          <div style={{ fontSize: 12, color: t.textMuted, lineHeight: 1.6, marginBottom: 16 }}>
            This will permanently remove the presentation and all its slides. This action cannot be undone.
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <Btn variant="secondary">Cancel</Btn>
            <Btn variant="primary">Delete</Btn>
          </div>
        </div>
      </PreviewSection>

    </div>
  );
}

