// Design tokens — CSS variable references.
// Actual values defined in index.html :root (dark) and [data-theme="light"].
export const t = {
  bg:           'var(--bg)',
  surface1:     'var(--surface1)',
  surface2:     'var(--surface2)',
  surface3:     'var(--surface3)',
  surface4:     'var(--surface4)',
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
  // Bold
  violet:   '#9060ff',
  sky:      '#0ab4f0',
  teal:     '#00c898',
  lime:     '#8cd018',
  amber:    '#f0a800',
  rose:     '#ff2d68',
  // Soft
  lavender: '#ccc0ff',
  azure:    '#9ed0fc',
  mint:     '#88dece',
  sage:     '#b8ea90',
  honey:    '#fad880',
  blush:    '#ffb4cc',
};

export const accentBg = {
  violet:   'rgba(144,96,255,0.10)',
  sky:      'rgba(10,180,240,0.10)',
  teal:     'rgba(0,200,152,0.10)',
  lime:     'rgba(140,208,24,0.10)',
  amber:    'rgba(240,168,0,0.10)',
  rose:     'rgba(255,45,104,0.10)',
  lavender: 'rgba(204,192,255,0.12)',
  azure:    'rgba(158,208,252,0.12)',
  mint:     'rgba(136,222,206,0.12)',
  sage:     'rgba(184,234,144,0.12)',
  honey:    'rgba(250,216,128,0.12)',
  blush:    'rgba(255,180,204,0.12)',
};
