# Presence Avatars — Custom Tooltips with Account Role

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace native browser `title` tooltips on presence avatars with custom styled tooltips that drop downward and show each user's name + account role.

**Architecture:** Each user broadcasts their account role (`admin` / `copresenter` / `viewer`) via Liveblocks presence after fetching it from Supabase. `PresenceBar` reads `other.presence.role` for each avatar and renders a custom tooltip on hover.

**Tech Stack:** React 18, Liveblocks v2 (`useSelf`, `useOthers`, `useUpdateMyPresence`), Vite, existing design tokens (`t.*` from `src/tokens.js`)

---

## Files

- Modify: `src/liveblocks.config.ts` — add `role: string` to `Presence` type
- Modify: `src/components/ViewerPage.jsx` — add `role: ''` to `initialPresence`
- Modify: `src/components/Viewer.jsx` — call `updateMyPresence({ role })` after Supabase fetch
- Modify: `src/components/PresenceBar.jsx` — replace `title` attr with custom tooltip, pass `role` prop

---

### Task 1: Add `role` to Presence type and initialPresence

**Files:**
- Modify: `src/liveblocks.config.ts`
- Modify: `src/components/ViewerPage.jsx`

- [ ] **Step 1: Update Presence type in `src/liveblocks.config.ts`**

Current `Presence` type (lines 13–17):
```ts
type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
};
```

Replace with:
```ts
type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;
};
```

- [ ] **Step 2: Add `role: ''` to `initialPresence` in `src/components/ViewerPage.jsx`**

Current `initialPresence` (lines 12–15):
```jsx
initialPresence={{
  cursor: null,
  name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
  avatar: user.user_metadata?.avatar_url || '',
}}
```

Replace with:
```jsx
initialPresence={{
  cursor: null,
  name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
  avatar: user.user_metadata?.avatar_url || '',
  role: '',
}}
```

- [ ] **Step 3: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` with no TypeScript errors

- [ ] **Step 4: Commit**

```bash
git add src/liveblocks.config.ts src/components/ViewerPage.jsx
git commit -m "feat: add role field to Liveblocks presence type"
```

---

### Task 2: Broadcast role via presence in Viewer.jsx

**Files:**
- Modify: `src/components/Viewer.jsx`

- [ ] **Step 1: Update the Supabase role fetch to also call `updateMyPresence`**

Find this block (around line 30–33):
```js
useEffect(() => {
  supabase.from('presentation_users').select('role').eq('id', user.id).single()
    .then(({ data }) => { if (data?.role) setUserRole(data.role); });
}, [user.id]);
```

Replace with:
```js
useEffect(() => {
  supabase.from('presentation_users').select('role').eq('id', user.id).single()
    .then(({ data }) => {
      if (data?.role) {
        setUserRole(data.role);
        updateMyPresence({ role: data.role });
      }
    });
}, [user.id]);
```

Note: `updateMyPresence` is already declared on line 56 via `const updateMyPresence = useUpdateMyPresence();` — no new imports needed.

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` with no errors

- [ ] **Step 3: Commit**

```bash
git add src/components/Viewer.jsx
git commit -m "feat: broadcast account role into Liveblocks presence"
```

---

### Task 3: Custom tooltip in PresenceBar

**Files:**
- Modify: `src/components/PresenceBar.jsx`

This task fully rewrites `PresenceBar.jsx`. The changes are:
1. Remove `title` attribute from the avatar wrapper `div`
2. Add `role` prop to `Avatar`
3. Replace the old tooltip (which used `bottom: calc(100% + 6px)` — upward) with one that drops **downward** (`top: calc(100% + 6px)`)
4. Tooltip shows name on line 1, formatted role on line 2
5. Add `roleLabel()` helper
6. Pass `role` from `self.presence?.role` and `other.presence?.role`

- [ ] **Step 1: Replace the full contents of `src/components/PresenceBar.jsx`**

```jsx
import { useState } from 'react';
import { useOthers, useSelf } from '../liveblocks.config';
import { t } from '../tokens';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];

function getColor(name) {
  const code = (name || '').charCodeAt(0);
  return PALETTE[code % PALETTE.length];
}

function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'copresenter') return 'Co-presenter';
  if (role === 'viewer') return 'Viewer';
  return '';
}

function Avatar({ name, avatar, role, isYou, zIndex }) {
  const [hovered, setHovered] = useState(false);
  const color = getColor(name);
  const initial = (name || '?').charAt(0).toUpperCase();
  const label = roleLabel(role);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        zIndex: hovered ? 20 : zIndex,
        marginLeft: -8,
        flexShrink: 0,
        transition: t.trans,
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
      }}
    >
      <div style={{
        width: 28,
        height: 28,
        borderRadius: '50%',
        background: color,
        border: `2px solid ${isYou ? t.accent : t.surface1}`,
        boxShadow: isYou ? `0 0 0 1px ${t.accent}40` : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 11,
        fontWeight: 700,
        color: '#fff',
        fontFamily: t.font,
        overflow: 'hidden',
        position: 'relative',
        transition: t.trans,
      }}>
        {initial}
        {avatar && (
          <img
            src={avatar}
            alt=""
            onError={(e) => { e.target.style.display = 'none'; }}
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%',
              objectFit: 'cover', borderRadius: '50%',
            }}
          />
        )}
      </div>

      {hovered && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 6px)',
          left: '50%',
          transform: 'translateX(-50%)',
          background: t.surface3,
          border: `1px solid ${t.border}`,
          borderRadius: t.r.sm,
          padding: '6px 10px',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 50,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: t.text, fontFamily: t.font }}>
            {isYou ? `${name} (you)` : name}
          </div>
          {label && (
            <div style={{ fontSize: 11, fontWeight: 500, color: t.textMuted, fontFamily: t.font, marginTop: 2 }}>
              {label}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function PresenceBar() {
  const self = useSelf();
  const others = useOthers();
  const MAX = 5;
  const total = others.length;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      paddingLeft: 8,
    }}>
      {self && (
        <Avatar
          name={self.info?.name || self.presence?.name || 'You'}
          avatar={self.info?.avatar || self.presence?.avatar}
          role={self.presence?.role}
          isYou
          zIndex={total + 2}
        />
      )}
      {others.slice(0, MAX).map((other, i) => (
        <Avatar
          key={other.connectionId}
          name={other.info?.name || other.presence?.name || 'Someone'}
          avatar={other.info?.avatar || other.presence?.avatar}
          role={other.presence?.role}
          isYou={false}
          zIndex={total - i}
        />
      ))}
      {total > MAX && (
        <div style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: t.surface3,
          border: `2px solid ${t.surface1}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          fontWeight: 600,
          color: t.textMuted,
          marginLeft: -8,
          fontFamily: t.font,
        }}>
          +{total - MAX}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` with no errors

- [ ] **Step 3: Commit**

```bash
git add src/components/PresenceBar.jsx
git commit -m "feat: custom downward tooltip with name and role on presence avatars"
```
