// src/pages/DesignSystemPage.jsx
import { useState } from 'react';
import { t, accentColors } from '../tokens';
import BoringAvatar from 'boring-avatars';

/* ── Avatar — Boring Pixel ─────────────────────────────── */
const BORING_COLORS = ['#0f0e0d', '#e8620a', '#f5a623', '#e8c890', '#f8f0e0'];
const PixelAvatar = ({ name, size = 40 }) => (
  <BoringAvatar size={size} name={name} variant="pixel" colors={BORING_COLORS} square={false} />
);

const CONCEPT_NAMES = ['Anna Koval', 'Dmytro Bondar', 'Sofia Melnyk', 'Ivan Petrenko', 'Olga Shevchenko', 'Roman Lysenko'];
import { useTheme } from '../context/ThemeContext';
import SegmentedControl from '../components/SegmentedControl';
import Button from '../components/Button';
import Input from '../components/Input';
import Toggle from '../components/Toggle';
import Checkbox from '../components/Checkbox';
import Radio from '../components/Radio';
import Avatar from '../components/Avatar';
import {
  House, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, CaretLeft, CaretRight,
  MagnifyingGlass, Plus, Minus, X, Check, PencilSimple, Trash, Copy, Download,
  Upload, Bell, Gear, Funnel, List, SquaresFour, LinkSimple, ShareNetwork,
  User, Users, UserPlus, At, ChatText, Heart, Star, Bookmark,
  Image, Camera, Play, Pause, SpeakerHigh, File, FileText, Folder,
  Lock, LockOpen, Eye, EyeSlash, Clock, CalendarBlank,
  Info, WarningCircle, CheckCircle, XCircle, Tag, Globe, Lightning, Sparkle, Flag, MapPin,
} from '@phosphor-icons/react';

const ICON_SET = [
  { Icon: House,           name: 'House' },
  { Icon: ArrowLeft,       name: 'ArrowLeft' },
  { Icon: ArrowRight,      name: 'ArrowRight' },
  { Icon: ArrowUp,         name: 'ArrowUp' },
  { Icon: ArrowDown,       name: 'ArrowDown' },
  { Icon: CaretLeft,       name: 'CaretLeft' },
  { Icon: CaretRight,      name: 'CaretRight' },
  { Icon: MagnifyingGlass, name: 'Search' },
  { Icon: Plus,            name: 'Plus' },
  { Icon: Minus,           name: 'Minus' },
  { Icon: X,               name: 'X' },
  { Icon: Check,           name: 'Check' },
  { Icon: PencilSimple,    name: 'Pencil' },
  { Icon: Trash,           name: 'Trash' },
  { Icon: Copy,            name: 'Copy' },
  { Icon: Download,        name: 'Download' },
  { Icon: Upload,          name: 'Upload' },
  { Icon: Bell,            name: 'Bell' },
  { Icon: Gear,            name: 'Gear' },
  { Icon: Funnel,          name: 'Funnel' },
  { Icon: List,            name: 'List' },
  { Icon: SquaresFour,     name: 'Grid' },
  { Icon: LinkSimple,      name: 'Link' },
  { Icon: ShareNetwork,    name: 'Share' },
  { Icon: User,            name: 'User' },
  { Icon: Users,           name: 'Users' },
  { Icon: UserPlus,        name: 'UserPlus' },
  { Icon: At,              name: 'At' },
  { Icon: ChatText,        name: 'Chat' },
  { Icon: Heart,           name: 'Heart' },
  { Icon: Star,            name: 'Star' },
  { Icon: Bookmark,        name: 'Bookmark' },
  { Icon: Image,           name: 'Image' },
  { Icon: Camera,          name: 'Camera' },
  { Icon: Play,            name: 'Play' },
  { Icon: Pause,           name: 'Pause' },
  { Icon: SpeakerHigh,     name: 'Speaker' },
  { Icon: File,            name: 'File' },
  { Icon: FileText,        name: 'FileText' },
  { Icon: Folder,          name: 'Folder' },
  { Icon: Lock,            name: 'Lock' },
  { Icon: LockOpen,        name: 'LockOpen' },
  { Icon: Eye,             name: 'Eye' },
  { Icon: EyeSlash,        name: 'EyeSlash' },
  { Icon: Clock,           name: 'Clock' },
  { Icon: CalendarBlank,   name: 'Calendar' },
  { Icon: Info,            name: 'Info' },
  { Icon: WarningCircle,   name: 'Warning' },
  { Icon: CheckCircle,     name: 'CheckCircle' },
  { Icon: XCircle,         name: 'XCircle' },
  { Icon: Tag,             name: 'Tag' },
  { Icon: Globe,           name: 'Globe' },
  { Icon: Lightning,       name: 'Lightning' },
  { Icon: Sparkle,         name: 'Sparkle' },
  { Icon: Flag,            name: 'Flag' },
  { Icon: MapPin,          name: 'MapPin' },
];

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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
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

/* ─────────────────────────────────────────────────
   COMPONENT SHOWCASE — right panel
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

/* -- The component showcase -- */
function UIPreview() {
  const [demo1, setDemo1] = useState('week');
  const [demo2, setDemo2] = useState('published');
  const [demo3, setDemo3] = useState('all');
  const [inputVal, setInputVal] = useState('');
  const [inputErr, setInputErr] = useState('');
  const [iconWeight, setIconWeight] = useState('bold');
  const [iconSearch, setIconSearch] = useState('');
  const [tog1, setTog1] = useState(true);
  const [tog2, setTog2] = useState(false);
  const [chk1, setChk1] = useState(true);
  const [chk2, setChk2] = useState(false);
  const [chk3, setChk3] = useState(false);
  const [radio, setRadio] = useState('b');

  return (
    <div style={{ padding: '40px 80px 80px', fontFamily: t.font }}>

      <div style={{ marginBottom: 40 }}>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: t.text }}>
          Components
        </div>
      </div>

      <PreviewSection label="Button">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Variants</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="primary">Create</Button>
              <Button variant="secondary">Edit</Button>
              <Button variant="ghost">Cancel</Button>
              <Button variant="danger">Delete</Button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Sizes</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>With icon</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="primary"    leadingIcon={Plus}>Create</Button>
              <Button variant="secondary"  leadingIcon={Upload}>Upload</Button>
              <Button variant="ghost"      leadingIcon={MagnifyingGlass}>Search</Button>
              <Button variant="danger"     leadingIcon={Trash}>Delete</Button>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Icon only</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button variant="primary"   leadingIcon={Plus} />
              <Button variant="secondary" leadingIcon={Gear} />
              <Button variant="ghost"     leadingIcon={MagnifyingGlass} />
              <Button variant="danger"    leadingIcon={Trash} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Icon only — sizes</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Button size="sm" variant="secondary" leadingIcon={Plus} />
              <Button size="md" variant="secondary" leadingIcon={Plus} />
              <Button size="lg" variant="secondary" leadingIcon={Plus} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Disabled</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="primary"   disabled>Create</Button>
              <Button variant="secondary" disabled>Edit</Button>
              <Button variant="ghost"     disabled>Cancel</Button>
              <Button variant="danger"    disabled>Delete</Button>
            </div>
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Input">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Default</div>
            <Input
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              placeholder="Placeholder text"
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Leading icon</div>
            <Input
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              placeholder="Search…"
              leadingIcon={MagnifyingGlass}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Error</div>
            <Input
              value={inputErr}
              onChange={e => setInputErr(e.target.value)}
              placeholder="Invalid value"
              error
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Disabled</div>
            <Input
              value="Can't touch this"
              placeholder=""
              disabled
            />
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Toggle">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>On / Off</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Toggle checked={tog1} onChange={setTog1} />
              <Toggle checked={tog2} onChange={setTog2} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Sizes</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Toggle checked={tog1} onChange={setTog1} size="sm" />
              <Toggle checked={tog1} onChange={setTog1} size="md" />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Disabled</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Toggle checked={true}  disabled />
              <Toggle checked={false} disabled />
            </div>
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Checkbox">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Checked / Unchecked</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Checkbox checked={chk1} onChange={setChk1} />
              <Checkbox checked={chk2} onChange={setChk2} />
              <Checkbox checked={chk3} onChange={setChk3} indeterminate />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Disabled</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Checkbox checked={true}  disabled />
              <Checkbox checked={false} disabled />
            </div>
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Radio">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Group</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Radio checked={radio === 'a'} onChange={() => setRadio('a')} />
              <Radio checked={radio === 'b'} onChange={() => setRadio('b')} />
              <Radio checked={radio === 'c'} onChange={() => setRadio('c')} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Disabled</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Radio checked={true}  disabled />
              <Radio checked={false} disabled />
            </div>
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Avatar">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Sizes</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Avatar name="Maksym Lozianko" size="xs" />
              <Avatar name="Maksym Lozianko" size="sm" />
              <Avatar name="Maksym Lozianko" size="md" />
              <Avatar name="Maksym Lozianko" size="lg" />
              <Avatar name="Maksym Lozianko" size="xl" />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Initials colors</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Avatar name="Anna Koval" />
              <Avatar name="Dmytro Bondar" />
              <Avatar name="Sofia Melnyk" />
              <Avatar name="Ivan Petrenko" />
              <Avatar name="Olga Shevchenko" />
              <Avatar name="Roman Lysenko" />
              <Avatar name="Kate Moroz" />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Status dot</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Avatar name="Anna Koval"    online={true}  />
              <Avatar name="Dmytro Bondar" online={false} />
              <Avatar name="Sofia Melnyk" online={true}  />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>Fallback</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Avatar />
              <Avatar name="Single" />
            </div>
          </div>

        </div>
      </PreviewSection>

      <PreviewSection label="Avatar">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {CONCEPT_NAMES.map(name => <PixelAvatar key={name} name={name} size={40} />)}
        </div>
      </PreviewSection>

      <PreviewSection label="Icons">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
          <SegmentedControl
            options={[
              { value: 'thin',    label: 'Thin' },
              { value: 'regular', label: 'Regular' },
              { value: 'bold',    label: 'Bold' },
              { value: 'fill',    label: 'Fill' },
            ]}
            value={iconWeight}
            onChange={setIconWeight}
          />
          <div style={{ flex: 1 }}>
            <Input
              value={iconSearch}
              onChange={e => setIconSearch(e.target.value)}
              placeholder="Search icons…"
              leadingIcon={MagnifyingGlass}
            />
          </div>
        </div>
        {(() => {
          const q = iconSearch.trim().toLowerCase();
          const icons = q
            ? ICON_SET.filter(i => i.name.toLowerCase().includes(q))
            : ICON_SET.slice(0, 16);
          return icons.length === 0
            ? <div style={{ fontSize: 12, color: t.textMuted, padding: '12px 0' }}>No icons found</div>
            : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4 }}>
                {icons.map(({ Icon, name }) => (
                  <div key={name} style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    gap: 6, padding: '10px 4px',
                    borderRadius: t.r.md,
                    cursor: 'default',
                    transition: t.trans,
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = t.surface2}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <Icon size={20} weight={iconWeight} color={t.text} />
                    <span style={{ fontSize: 9, color: t.textMuted, textAlign: 'center', lineHeight: 1.2 }}>
                      {name}
                    </span>
                  </div>
                ))}
              </div>
            );
        })()}
      </PreviewSection>

      <PreviewSection label="SegmentedControl" noBorder>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>3 options · text only</div>
            <SegmentedControl
              options={[
                { value: 'day',   label: 'Day' },
                { value: 'week',  label: 'Week' },
                { value: 'month', label: 'Month' },
              ]}
              value={demo1}
              onChange={setDemo1}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>2 options · with dots</div>
            <SegmentedControl
              options={[
                { value: 'published', label: 'Published', dot: '#4ade80' },
                { value: 'draft',     label: 'Draft',     dot: t.textMuted },
              ]}
              value={demo2}
              onChange={setDemo2}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 10 }}>4 options</div>
            <SegmentedControl
              options={[
                { value: 'all',      label: 'All' },
                { value: 'active',   label: 'Active' },
                { value: 'paused',   label: 'Paused' },
                { value: 'archived', label: 'Archived' },
              ]}
              value={demo3}
              onChange={setDemo3}
            />
          </div>

        </div>
      </PreviewSection>

    </div>
  );
}

