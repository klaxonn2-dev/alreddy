# Theme Switching Design

## Goal

Add Dark / Light / Auto theme switching to the app. User preference persists per-account in Supabase and is cached in localStorage for instant load.

## Architecture

### Token system — CSS Variables

`src/tokens.js` changes all color values from hardcoded hex to CSS variable references:

```js
export const t = {
  bg:          'var(--bg)',
  surface1:    'var(--surface1)',
  surface2:    'var(--surface2)',
  surface3:    'var(--surface3)',
  border:      'var(--border)',
  borderHover: 'var(--border-hover)',
  accent:      'var(--accent)',
  accentHover: 'var(--accent-hover)',
  accentDim:   'var(--accent-dim)',
  text:        'var(--text)',
  textSub:     'var(--text-sub)',
  textMuted:   'var(--text-muted)',
  // font, ease, trans, r — unchanged
};
```

Components do not change their import. `import { t } from '../tokens'` continues to work — `t.bg` now returns `'var(--bg)'` instead of `'#111111'`.

`accentColors` and `accentBg` remain as hardcoded hex — they are for slide/deck accent colors, not UI theme.

Any places using `${t.accent}22` (hex-alpha suffix) are replaced with pre-built alpha tokens added to `t`:
- `t.accentAlpha10` → `'var(--accent-alpha-10)'`
- `t.accentAlpha20` → `'var(--accent-alpha-20)'`

### CSS variable values — index.html

Two blocks added to the global `<style>` in `index.html`:

```css
:root {
  --bg: #111111;
  --surface1: #1a1a1a;
  --surface2: #1f1f1f;
  --surface3: #252525;
  --border: #252525;
  --border-hover: #2e2e2e;
  --accent: #f06840;
  --accent-hover: #d45830;
  --accent-dim: rgba(240,104,64,0.12);
  --accent-alpha-10: rgba(240,104,64,0.10);
  --accent-alpha-20: rgba(240,104,64,0.20);
  --text: #f2f2f2;
  --text-sub: #888888;
  --text-muted: #555555;
}

[data-theme="light"] {
  --bg: #f5f4f2;
  --surface1: #ffffff;
  --surface2: #eeede9;
  --surface3: #e5e4e0;
  --border: #e0deda;
  --border-hover: #d0cfc9;
  --accent: #f06840;
  --accent-hover: #d45830;
  --accent-dim: rgba(240,104,64,0.10);
  --accent-alpha-10: rgba(240,104,64,0.10);
  --accent-alpha-20: rgba(240,104,64,0.18);
  --text: #1a1918;
  --text-sub: #6b6965;
  --text-muted: #9e9b97;
}
```

The `body` background in `index.html` changes from hardcoded `#0d0d0d` to `var(--bg)`.

Note: `GeneratedViewer` and slide-rendering components use hardcoded dark colors intentionally — they are not themed.

### ThemeContext — src/context/ThemeContext.jsx

Manages theme state. Three modes: `'auto'` | `'dark'` | `'light'`.

**Init (before first render):**
1. Read `localStorage.getItem('theme')` — default `'auto'`
2. Resolve effective theme: `'auto'` → check `prefers-color-scheme`
3. Set `document.documentElement.dataset.theme` immediately (no flash)

**After user logs in:**
- Fetch `presentation_users.theme` from Supabase
- If it differs from localStorage, apply and sync

**`toggleTheme(next: 'auto' | 'dark' | 'light')`:**
1. `localStorage.setItem('theme', next)`
2. Resolve and apply `data-theme` attribute on `<html>`
3. `supabase.from('presentation_users').update({ theme: next }).eq('id', user.id)`

**Auto mode:**
- Adds `window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', ...)` listener
- Cleans up on unmount or when mode changes away from `'auto'`

**Exported:** `ThemeProvider` component + `useTheme()` hook → `{ theme, setTheme }`

`ThemeProvider` wraps `App.jsx` alongside `AuthContextProvider`.

### Supabase migration

New file `supabase/migrations/014_user_theme.sql`:

```sql
ALTER TABLE presentation_users
ADD COLUMN IF NOT EXISTS theme text DEFAULT 'auto';
```

### UI — Theme submenu in avatar dropdown

In `AppShell.jsx`, the `UserMenu` dropdown gains a "Theme" menu item with a flyout submenu.

**Structure:**
```
┌──────────────────────┐
│ user@email.com       │
├──────────────────────┤
│ Theme           ›    │ ← hover opens submenu
├──────────────────────┤
│ Sign out             │
└──────────────────────┘
         ┌────────────────┐
         │ ● Auto         │  ← active = bold + coral dot
         │   Dark         │
         │   Light        │
         └────────────────┘
```

**Submenu UX — overlap + delay:**
- Submenu positioned `margin-left: -8px` so it overlaps the parent menu by 8px — no gap for the cursor to cross
- `z-index` of submenu is higher than parent
- Close delay: 150ms timeout before hiding; cancelled if cursor re-enters either element
- Opened on `mouseenter` of the "Theme" row, kept open while cursor is over parent row OR submenu
- Order of options: **Auto → Dark → Light**
- Active option: bold text + small coral dot on the right

**Implementation pattern:**
```jsx
const [subOpen, setSubOpen] = useState(false);
const closeTimer = useRef(null);

const openSub = () => {
  clearTimeout(closeTimer.current);
  setSubOpen(true);
};
const closeSub = () => {
  closeTimer.current = setTimeout(() => setSubOpen(false), 150);
};
```

Both the "Theme" row and the submenu call `openSub` on `mouseenter` and `closeSub` on `mouseleave`.

## Files changed

| File | Change |
|------|--------|
| `src/tokens.js` | Color values → CSS var references; add alpha tokens |
| `index.html` | Add `:root` + `[data-theme="light"]` CSS var blocks; `body` bg → `var(--bg)` |
| `src/context/ThemeContext.jsx` | New file — ThemeProvider + useTheme |
| `src/App.jsx` | Wrap with ThemeProvider |
| `src/layouts/AppShell.jsx` | Theme submenu in UserMenu dropdown |
| `supabase/migrations/014_user_theme.sql` | Add `theme` column to `presentation_users` |

## What is NOT themed

- `GeneratedViewer.jsx` — intentionally dark, slide viewer
- `public/slide-styles.css` — Hily brand colors for slides
- Hardcoded colors inside slide templates
