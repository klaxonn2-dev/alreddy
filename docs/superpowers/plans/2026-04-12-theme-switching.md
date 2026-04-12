# Theme Switching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Auto/Dark/Light theme switching — CSS variables for zero component rewrites, per-user Supabase persistence, localStorage for instant load.

**Architecture:** `tokens.js` color values become `'var(--token)'` strings. CSS variable blocks in `index.html` define both themes. `ThemeContext` manages mode + syncs to Supabase. Theme submenu in avatar dropdown.

**Tech Stack:** React 18, Vite, Supabase JS v2, CSS custom properties, `prefers-color-scheme` media query.

---

## File Map

| File | Action |
|------|--------|
| `src/tokens.js` | Modify — colors → CSS var strings, add alpha tokens |
| `index.html` | Modify — add `:root` + `[data-theme="light"]` blocks, fix `body` bg |
| `src/context/ThemeContext.jsx` | Create — ThemeProvider + useTheme hook |
| `src/App.jsx` | Modify — wrap routes with ThemeProvider |
| `src/layouts/AppShell.jsx` | Modify — add ThemeMenuItem to UserMenu |
| `supabase/migrations/014_user_theme.sql` | Create — add theme column |

---

## Task 1: Supabase migration

**Files:**
- Create: `supabase/migrations/014_user_theme.sql`

- [ ] **Step 1: Create migration file**

```sql
-- supabase/migrations/014_user_theme.sql
ALTER TABLE presentation_users
ADD COLUMN IF NOT EXISTS theme text DEFAULT 'auto';
```

- [ ] **Step 2: Apply migration via MCP**

Use the `mcp__supabase__apply_migration` tool with name `014_user_theme` and the SQL above.

- [ ] **Step 3: Verify column exists**

Use `mcp__supabase__execute_sql` to run:
```sql
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'presentation_users' AND column_name = 'theme';
```
Expected: one row with `column_name = theme`, `data_type = text`, `column_default = 'auto'`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/014_user_theme.sql
git commit -m "feat: add theme column to presentation_users"
```

---

## Task 2: Update tokens.js

**Files:**
- Modify: `src/tokens.js`

- [ ] **Step 1: Replace the file content**

Replace `src/tokens.js` entirely with:

```js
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
```

- [ ] **Step 2: Commit**

```bash
git add src/tokens.js
git commit -m "feat: convert tokens to CSS variable references"
```

---

## Task 3: Update index.html

**Files:**
- Modify: `index.html`

- [ ] **Step 1: Replace the `<style>` block**

Replace the entire `<style>...</style>` block (lines 12–55) with:

```html
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%;
    overflow: hidden;
  }
  html { scroll-behavior: smooth; }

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
    --accent-alpha-40: rgba(240,104,64,0.40);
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
    --accent-alpha-40: rgba(240,104,64,0.32);
    --text: #1a1918;
    --text-sub: #6b6965;
    --text-muted: #9e9b97;
  }

  body {
    background: var(--bg);
    font-family: 'Outfit', system-ui, sans-serif;
    color: var(--text);
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  /* Noise overlay */
  body::before {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 9999;
    pointer-events: none;
    opacity: 0.025;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
    background-repeat: repeat;
    background-size: 128px;
  }
  [data-theme="light"] body::before { opacity: 0.015; }
  :focus-visible {
    outline: 2px solid rgba(155, 143, 255, 0.6);
    outline-offset: 2px;
    border-radius: 4px;
  }
  ::selection {
    background: rgba(155, 143, 255, 0.25);
    color: var(--text);
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
</style>
```

- [ ] **Step 2: Verify in browser**

Start dev server (`npm run dev`). Open app. Background should be dark (`#111111`). Open DevTools → Elements → `<html>`. Manually add `data-theme="light"` attribute. Background should change to `#f5f4f2` (warm paper). Remove attribute to restore dark.

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add CSS variable theme blocks to index.html"
```

---

## Task 4: Fix hex-alpha patterns in existing components

**Files:**
- Modify: `src/layouts/AppShell.jsx`
- Modify: `src/pages/OrgMembers.jsx`
- (Check any other files found by grep)

The codebase has places where accent color is used with hex-alpha suffixes like `t.accent + '33'` or `` `${t.accent}66` ``. Since `t.accent` is now `'var(--accent)'`, these produce invalid CSS. Replace them with the new alpha tokens.

- [ ] **Step 1: Find all occurrences**

```bash
grep -rn "t\.accent[^H]" src/ --include="*.jsx" | grep -v "//\|accentHover\|accentDim\|accentAlpha\|accentColors\|accentBg"
```

Expected output includes lines in `AppShell.jsx` and `OrgMembers.jsx` with patterns like:
- `t.accent + '33'` → replace with `t.accentAlpha20`
- `t.accent + '66'` → replace with `t.accentAlpha40`  
- `` `${t.accent}22` `` → replace with `t.accentAlpha10`
- `` `${t.accent}33` `` → replace with `t.accentAlpha20`
- `` `${t.accent}66` `` → replace with `t.accentAlpha40`
- `` `${t.accent}1a` `` → replace with `t.accentAlpha10`

- [ ] **Step 2: Fix AppShell.jsx Avatar usage**

In `src/layouts/AppShell.jsx`, find the UserMenu avatar button style. It has:
```js
background: t.accent + '33',
border: `1.5px solid ${t.accent}66`,
```
Replace with:
```js
background: t.accentAlpha20,
border: `1.5px solid ${t.accentAlpha40}`,
```

Wait — `t.accentAlpha40` is a CSS var string, so it cannot go inside a template literal that expects a color. Use it directly:
```js
background: t.accentAlpha20,
border: `1.5px solid var(--accent-alpha-40)`,
```

Or more consistently, since all `t.*` values are now CSS var strings, just use them directly without template interpolation for border color:
```js
background: t.accentAlpha20,
border: '1.5px solid var(--accent-alpha-40)',
```

- [ ] **Step 3: Fix OrgMembers.jsx Avatar usage**

In `src/pages/OrgMembers.jsx`, find the `Avatar` function (around line 281). It has:
```js
background: t.accent + '33', border: `1.5px solid ${t.accent}66`,
```
Replace with:
```js
background: t.accentAlpha20, border: '1.5px solid var(--accent-alpha-40)',
```

- [ ] **Step 4: Fix any remaining occurrences found in Step 1**

For each remaining file, apply the same pattern substitution.

- [ ] **Step 5: Verify no broken patterns remain**

```bash
grep -rn "t\.accent + \|t\.accent\`\|{t\.accent}" src/ --include="*.jsx"
```

Expected: no output (all replaced).

- [ ] **Step 6: Commit**

```bash
git add src/layouts/AppShell.jsx src/pages/OrgMembers.jsx
git commit -m "fix: replace hex-alpha accent patterns with CSS var tokens"
```

---

## Task 5: Create ThemeContext

**Files:**
- Create: `src/context/ThemeContext.jsx`

- [ ] **Step 1: Create the file**

```jsx
// src/context/ThemeContext.jsx
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

function resolveEffective(mode) {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return '';   // '' = no attribute = dark default
  // auto: follow system
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : '';
}

function applyToDOM(mode) {
  const effective = resolveEffective(mode);
  if (effective === 'light') {
    document.documentElement.dataset.theme = 'light';
  } else {
    delete document.documentElement.dataset.theme;
  }
}

// Apply immediately on module load — runs before React renders, prevents flash.
const _saved = localStorage.getItem('theme') ?? 'auto';
applyToDOM(_saved);

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState(_saved);
  const cleanupRef = useRef(null);

  // Sync from Supabase after login
  useEffect(() => {
    if (!user) return;
    supabase
      .from('presentation_users')
      .select('theme')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (data?.theme && data.theme !== theme) {
          _applyTheme(data.theme);
        }
      });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // System theme listener — only active in auto mode
  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;

    if (theme === 'auto') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      const handler = () => applyToDOM('auto');
      mq.addEventListener('change', handler);
      cleanupRef.current = () => mq.removeEventListener('change', handler);
    }

    return () => { cleanupRef.current?.(); };
  }, [theme]);

  function _applyTheme(next) {
    localStorage.setItem('theme', next);
    applyToDOM(next);
    setThemeState(next);
  }

  function setTheme(next) {
    _applyTheme(next);
    if (user) {
      supabase
        .from('presentation_users')
        .update({ theme: next })
        .eq('id', user.id);
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
```

- [ ] **Step 2: Commit**

```bash
git add src/context/ThemeContext.jsx
git commit -m "feat: add ThemeContext with auto/dark/light modes"
```

---

## Task 6: Wrap App.jsx with ThemeProvider

**Files:**
- Modify: `src/App.jsx`

- [ ] **Step 1: Add ThemeProvider import**

Add to the imports at the top of `src/App.jsx`:
```js
import { ThemeProvider } from './context/ThemeContext';
```

- [ ] **Step 2: Wrap routes with ThemeProvider**

In the `App()` return, wrap `<Routes>` with `<ThemeProvider>`. It must be inside `<AuthContextProvider>` (because ThemeProvider calls `useAuth()`):

```jsx
export default function App() {
  return (
    <BrowserRouter>
      <AuthContextProvider>
        <ThemeProvider>
          <Routes>
            {/* ... all existing routes unchanged ... */}
          </Routes>
        </ThemeProvider>
      </AuthContextProvider>
    </BrowserRouter>
  );
}
```

- [ ] **Step 3: Verify in browser**

Start `npm run dev`. App should load dark theme by default. Open DevTools console — no errors. Open DevTools Elements — `<html>` should have no `data-theme` attribute.

Run in console:
```js
document.documentElement.dataset.theme = 'light'
```
Page should switch to warm paper (beige background).

- [ ] **Step 4: Commit**

```bash
git add src/App.jsx
git commit -m "feat: wrap App with ThemeProvider"
```

---

## Task 7: Theme submenu in AppShell UserMenu

**Files:**
- Modify: `src/layouts/AppShell.jsx`

- [ ] **Step 1: Add useTheme import**

At the top of `src/layouts/AppShell.jsx`, add:
```js
import { useTheme } from '../context/ThemeContext';
```

- [ ] **Step 2: Add ThemeMenuItem component**

Add this component at the bottom of `src/layouts/AppShell.jsx` (before the last line):

```jsx
function ThemeMenuItem() {
  const { theme, setTheme } = useTheme();
  const [subOpen, setSubOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const closeTimer = useRef(null);

  const openSub = () => {
    clearTimeout(closeTimer.current);
    setSubOpen(true);
  };
  const closeSub = () => {
    closeTimer.current = setTimeout(() => setSubOpen(false), 150);
  };

  const options = [
    { value: 'auto',  label: 'Auto' },
    { value: 'dark',  label: 'Dark' },
    { value: 'light', label: 'Light' },
  ];

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => { setHov(true); openSub(); }}
      onMouseLeave={() => { setHov(false); closeSub(); }}
    >
      <button
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: '7px 10px',
          background: hov || subOpen ? t.surface2 : 'transparent',
          border: 'none', borderRadius: t.r.lg,
          cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
          fontSize: 13, color: t.textSub,
          transition: 'background 150ms',
        }}
      >
        Theme
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: t.textMuted }}>
          <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {subOpen && (
        <div
          onMouseEnter={openSub}
          onMouseLeave={closeSub}
          style={{
            position: 'absolute',
            top: 0,
            left: 'calc(100% - 8px)',
            zIndex: 300,
            background: t.surface1,
            border: `1px solid ${t.border}`,
            borderRadius: t.r.xl,
            padding: 4,
            minWidth: 110,
            boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          }}
        >
          {options.map(opt => (
            <button
              key={opt.value}
              onClick={() => { setTheme(opt.value); setSubOpen(false); }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', padding: '7px 10px',
                background: 'transparent',
                border: 'none', borderRadius: t.r.md,
                cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
                fontSize: 13,
                color: theme === opt.value ? t.text : t.textSub,
                fontWeight: theme === opt.value ? 600 : 400,
                transition: 'background 150ms',
              }}
            >
              {opt.label}
              {theme === opt.value && (
                <div style={{
                  width: 5, height: 5, borderRadius: '50%',
                  background: t.accent, flexShrink: 0,
                }} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Add ThemeMenuItem to UserMenu dropdown**

Inside the `UserMenu` function, locate the dropdown `div` (the one that opens when `open` is true). Add `<ThemeMenuItem />` between the email line and the Sign out button:

```jsx
{open && (
  <div style={{ /* existing dropdown styles */ }}>
    {user?.email && (
      <p style={{ /* existing email styles */ }}>{user.email}</p>
    )}
    <ThemeMenuItem />
    <UserMenuItem onClick={() => { setOpen(false); setConfirmingSignOut(true); }} danger>
      Sign out
    </UserMenuItem>
  </div>
)}
```

- [ ] **Step 4: Verify submenu behavior**

In `npm run dev`:
1. Click avatar — dropdown opens
2. Hover "Theme" — submenu appears to the right, Auto has bold + coral dot
3. Move cursor from "Theme" row to submenu — submenu stays open (150ms delay + overlap)
4. Click "Light" — page switches to warm paper theme
5. Click "Dark" — page switches back to dark
6. Click "Auto" — page follows system preference
7. Reload page — theme is remembered (localStorage)

- [ ] **Step 5: Commit**

```bash
git add src/layouts/AppShell.jsx
git commit -m "feat: add theme submenu to avatar dropdown"
```

---

## Task 8: Smoke test full flow

- [ ] **Step 1: Test localStorage persistence**

1. Set theme to "Light" via dropdown
2. Hard refresh (`Cmd+Shift+R`)
3. Page should load as light theme with **no dark flash**

- [ ] **Step 2: Test Auto mode**

1. Set theme to "Auto"
2. Open DevTools → Rendering → "Emulate CSS media feature prefers-color-scheme" → "light"
3. Page should switch to light theme instantly
4. Change emulation back to "dark" — page switches back

- [ ] **Step 3: Test Supabase persistence**

1. Set theme to "Light"
2. Open a different browser / incognito
3. Log in with same account
4. Theme should load as "Light" (synced from Supabase)

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: theme switching complete — auto/dark/light with Supabase sync"
```
