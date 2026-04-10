// Design tokens — Framer dark aesthetic
// Flat, solid, zero glass. Tight spacing. One accent.
export const t = {
  bg:          '#111111',
  surface1:    '#1a1a1a',   // card / panel
  surface2:    '#1f1f1f',   // hover
  surface3:    '#252525',   // active / pressed / selected
  border:      '#252525',   // solid borders — no rgba
  borderHover: '#2e2e2e',
  accent:      '#f06840',   // single accent — coral
  accentHover: '#d45830',   // darkened hover shade
  accentDim:   'rgba(240,104,64,0.12)',
  text:        '#f2f2f2',
  textSub:     '#888888',
  textMuted:   '#555555',
  font:        "'Outfit', system-ui, sans-serif",
  ease:        'cubic-bezier(0.32, 0.72, 0, 1)',
  trans:       'background 200ms cubic-bezier(0.32,0.72,0,1), color 200ms cubic-bezier(0.32,0.72,0,1), border-color 200ms cubic-bezier(0.32,0.72,0,1), filter 200ms cubic-bezier(0.32,0.72,0,1), box-shadow 200ms cubic-bezier(0.32,0.72,0,1), transform 160ms cubic-bezier(0.32,0.72,0,1)',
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
