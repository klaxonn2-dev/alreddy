// Design tokens — CSS variable references.
// Actual values defined in index.html :root (dark) and [data-theme="light"].
export const t = {
  bg:           'var(--bg)',
  surface1:     'var(--surface1)',
  surface2:     'var(--surface2)',
  surface3:     'var(--surface3)',
  border:       'var(--border)',
  borderHover:  'var(--border-hover)',
  accent:       'var(--accent)',
  accentHover:  'var(--accent-hover)',
  accentDim:    'var(--accent-dim)',
  accentAlpha10: 'var(--accent-alpha-10)',
  accentAlpha20: 'var(--accent-alpha-20)',
  accentAlpha40: 'var(--accent-alpha-40)',
  text:         'var(--text)',
  textSub:      'var(--text-sub)',
  textMuted:    'var(--text-muted)',
  btnPrimaryText: 'var(--btn-primary-text)',
  cardHover:      'var(--card-hover)',
  viewerBg:       'var(--viewer-bg)',
  font:         "'Outfit', system-ui, sans-serif",
  ease:         'cubic-bezier(0.32, 0.72, 0, 1)',
  trans:        'background 200ms cubic-bezier(0.32,0.72,0,1), color 200ms cubic-bezier(0.32,0.72,0,1), border-color 200ms cubic-bezier(0.32,0.72,0,1), filter 200ms cubic-bezier(0.32,0.72,0,1), box-shadow 200ms cubic-bezier(0.32,0.72,0,1), transform 160ms cubic-bezier(0.32,0.72,0,1)',
  r: { sm: '5px', md: '8px', lg: '10px', xl: '12px', '2xl': '16px' },
};

export const accentColors = {
  violet: '#8b7fff',
  lime:   '#a8d94e',
  blue:   '#5aa8f5',
  coral:  '#f06840',
  pink:   '#e87ab8',
};

export const accentBg = {
  violet: 'rgba(139,127,255,0.1)',
  lime:   'rgba(168,217,78,0.1)',
  blue:   'rgba(90,168,245,0.1)',
  coral:  'rgba(240,104,64,0.1)',
  pink:   'rgba(232,122,184,0.1)',
};
