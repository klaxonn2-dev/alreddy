# Presence Avatars — Custom Tooltips with Account Role

**Goal:** Replace native browser `title` tooltips on avatars with custom styled tooltips that drop downward and show each user's name + account role.

**Architecture:** Broadcast each user's account role via Liveblocks presence so every connected client has all the data it needs without extra Supabase queries. PresenceBar reads role from presence and renders a custom tooltip on hover.

**Tech Stack:** React, Liveblocks v2 (`useSelf`, `useOthers`, `useUpdateMyPresence`), existing design tokens (`t.*`)

---

## Files

- Modify: `src/liveblocks.config.ts` — add `role: string` to `Presence` type
- Modify: `src/components/ViewerPage.jsx` — add `role: ''` to `initialPresence`
- Modify: `src/components/Viewer.jsx` — broadcast role into presence after Supabase fetch
- Modify: `src/components/PresenceBar.jsx` — replace `title` attr with custom tooltip component

---

## Data Flow

1. On mount, `Viewer.jsx` fetches `userRole` from `presentation_users.role` via Supabase (already done).
2. Once `userRole` is known, call `updateMyPresence({ role: userRole })`.
3. Each connected client sees `other.presence.role` for every other user.
4. `PresenceBar` passes role down to `Avatar`, which renders a custom tooltip.

---

## Tooltip Design

- Trigger: `onMouseEnter` / `onMouseLeave` on the avatar `div`
- Position: `position: absolute`, `top: calc(100% + 6px)`, `left: 50%`, `transform: translateX(-50%)` — drops downward, centered under avatar
- Content: two lines
  - Line 1: user name — `fontSize: 12`, `fontWeight: 600`, `color: t.text`
  - Line 2: formatted role — `fontSize: 11`, `fontWeight: 500`, `color: t.textMuted`
- Role label mapping: `admin` → `Admin`, `copresenter` → `Co-presenter`, `viewer` → `Viewer`, fallback `''`
- Style: `background: t.surface3`, `border: 1px solid t.border`, `borderRadius: t.r.sm`, `padding: 6px 10px`, `boxShadow: 0 4px 12px rgba(0,0,0,0.3)`, `pointerEvents: none`, `whiteSpace: nowrap`, `zIndex: 50`
- Remove `title` prop from the avatar `div` (no more native tooltip)

---

## Presence Type Change

```ts
// src/liveblocks.config.ts
type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;   // add this
};
```

---

## Viewer.jsx Change

```js
// After fetching role from Supabase:
supabase.from('presentation_users').select('role').eq('id', user.id).single()
  .then(({ data }) => {
    if (data?.role) {
      setUserRole(data.role);
      updateMyPresence({ role: data.role });
    }
  });
```

---

## PresenceBar Avatar Change

```jsx
// Avatar receives role prop (string | undefined)
// Tooltip renders below avatar when hovered, no title attr
function Avatar({ name, avatar, role, isYou, zIndex }) { ... }

// Role label helper
function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'copresenter') return 'Co-presenter';
  if (role === 'viewer') return 'Viewer';
  return '';
}
```

---

## Notes

- `ViewerPage.jsx` initialPresence: add `role: ''` as default (empty string until Supabase fetch completes in Viewer)
- Tooltip positioning works without a portal since `PresenceBar` is in the top bar (no overflow:hidden parent that clips it)

---

## Out of Scope

- Clicking avatars to see a full user list panel
- Presence-based role changes (promote/demote from avatar)
- Online/offline status dot on avatar
