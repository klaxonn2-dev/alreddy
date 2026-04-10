# Ephemeral Synced Drawing

**Goal:** Replace persistent Liveblocks stroke storage with ephemeral synced drawing — strokes appear in real-time for all participants, auto-fade after ~3s, and are never persisted.

**Architecture:** In-progress stroke points stream via Liveblocks presence (`currentStroke`). On mouse-up, the completed stroke is broadcast as a `STROKE_DONE` event. Every client maintains a local `fadingStrokes` array with timestamps and renders via `requestAnimationFrame`. No storage writes.

**Tech Stack:** React 18, Liveblocks v2 (`useOthers`, `useUpdateMyPresence`, `useBroadcastEvent`, `useEventListener`), HTML5 Canvas 2D, Chaikin smoothing algorithm.

---

## Files

- Modify: `src/liveblocks.config.ts` — add `currentStroke` to Presence, add `STROKE_DONE` to RoomEvent, remove `strokes` from Storage, remove `Stroke` type
- Modify: `src/components/ViewerPage.jsx` — remove `strokes: new LiveList([])` from `initialStorage`
- Modify: `src/components/Viewer.jsx` — pass `userName` to DrawingCanvas, remove `isParticipant` prop
- Rewrite: `src/components/DrawingCanvas.jsx` — full rewrite with new sync + fade system

---

## Data Model

### Presence (add `currentStroke`)
```ts
type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;
  currentStroke: { points: { x: number; y: number }[]; color: string } | null;
};
```

### RoomEvent (add `STROKE_DONE`)
```ts
type RoomEvent =
  | { type: 'CONFETTI'; seed: number }
  | { type: 'STROKE_DONE'; points: { x: number; y: number }[]; color: string };
```

### Storage — remove `strokes`
Remove `strokes: LiveList<Stroke>` from Storage type and `Stroke` export type entirely.

---

## Sync Flow

1. **Mouse down** → `isDrawing = true`, reset `currentPointsRef`
2. **Mouse move** → push point, call `updateMyPresence({ currentStroke: { points, color } })` (throttled to every 2nd point to reduce traffic)
3. **Mouse up** → `broadcastEvent({ type: 'STROKE_DONE', points: smoothed, color })`, clear presence `currentStroke: null`
4. **Other clients** receive `STROKE_DONE` → push `{ points, color, startedAt: Date.now() }` to local `fadingStrokes`
5. **Self** also adds own stroke to `fadingStrokes` on mouse-up (so it fades locally too)

---

## Color

Each user gets a color from the same `PALETTE` as `PresenceBar`, derived from their name:
```js
const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
function getUserColor(name) {
  return PALETTE[(name || '').charCodeAt(0) % PALETTE.length];
}
```

`DrawingCanvas` receives `userName` prop from `Viewer.jsx`.

---

## Fade Behavior

- `FADE_DELAY = 1000ms` — stroke stays opaque for 1s after completion
- `FADE_DURATION = 2000ms` — fades over 2s (total lifetime: 3s)
- Alpha formula: `Math.max(0, 1 - Math.max(0, age - FADE_DELAY) / FADE_DURATION)`
- Strokes with `age >= FADE_DELAY + FADE_DURATION` are removed from the array
- On slide change: `fadingStrokes = []` (clear all local strokes immediately)

---

## Rendering (RAF loop)

```
requestAnimationFrame loop (while canvas mounted):
  1. clearRect entire canvas
  2. For each other user's presence.currentStroke → draw with that user's color, opacity 1
  3. For own in-progress stroke (currentPointsRef) → draw with own color, opacity 1
  4. For each fadingStroke in local array → compute alpha, draw with that alpha
  5. Remove expired strokes from array
```

Stroke rendering uses Chaikin smoothing (2 iterations) before drawing.

---

## Chaikin Smoothing

Apply on render (not on storage). 2 iterations:
```js
function chaikin(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i], p1 = pts[i + 1];
    out.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
    out.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
  }
  out.push(pts[pts.length - 1]);
  return out;
}
```

---

## Draw Toggle

- Small pencil icon button at bottom-right of the slide area (same position as current)
- Only visible in fullscreen (via `isFullscreen` prop)
- Toggles `drawMode` local state
- When `drawMode = false`: canvas has `pointerEvents: none`, cursor normal
- When `drawMode = true`: canvas captures events, cursor is crosshair
- Other users' strokes render regardless of own `drawMode`

---

## DrawingCanvas Props

```jsx
<DrawingCanvas
  activeSlide={active}
  isFullscreen={isFullscreen}
  userName={user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Anonymous'}
/>
```

Removed: `isParticipant` (all users can draw).

---

## Removed

- `strokes: LiveList<Stroke>` from Storage type in `liveblocks.config.ts`
- `Stroke` type export from `liveblocks.config.ts`
- `LiveList` import from `liveblocks.config.ts` (no longer used after removing strokes)
- `strokes: new LiveList([])` from `initialStorage` in `ViewerPage.jsx`
- `LiveList` import from `ViewerPage.jsx` (no longer used)
- `useStorage`, `useMutation` imports in `DrawingCanvas.jsx` (replaced by presence/broadcast hooks)
- "Clear" button (strokes auto-fade, no manual clear needed)

---

## Out of Scope

- Undo (strokes are ephemeral, no history)
- Stroke thickness/color picker (fixed per user)
- Touch support
- Drawing outside fullscreen (toggle button hidden when not fullscreen)
