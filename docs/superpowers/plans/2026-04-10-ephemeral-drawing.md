# Ephemeral Synced Drawing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace persistent Liveblocks stroke storage with ephemeral synced drawing — strokes stream via presence in real-time, are broadcast on completion, auto-fade after 3s, and are never stored.

**Architecture:** In-progress stroke points go into Liveblocks presence (`currentStroke`). On mouse-up the completed stroke is broadcast as `STROKE_DONE`. Each client maintains a local `fadingStrokesRef` array and renders everything via a `requestAnimationFrame` loop. No Liveblocks storage mutations.

**Tech Stack:** React 18, Liveblocks v2 (`useOthers`, `useUpdateMyPresence`, `useBroadcastEvent`, `useEventListener`), HTML5 Canvas 2D, Chaikin smoothing.

---

## Files

- Modify: `src/liveblocks.config.ts` — remove `Stroke` type + `strokes` from Storage; add `currentStroke` to Presence; add `STROKE_DONE` to RoomEvent; remove `LiveList` import
- Modify: `src/components/ViewerPage.jsx` — add `currentStroke: null` to initialPresence; remove `strokes` from initialStorage; remove `LiveList` import
- Modify: `src/components/Viewer.jsx` — change `<DrawingCanvas>` props (line ~376)
- Rewrite: `src/components/DrawingCanvas.jsx` — new implementation

---

### Task 1: Update Liveblocks types

**Files:**
- Modify: `src/liveblocks.config.ts`

- [ ] **Step 1: Replace the full contents of `src/liveblocks.config.ts`**

```ts
import { createClient, LiveMap } from '@liveblocks/client';
import { createRoomContext } from '@liveblocks/react';

type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;
  currentStroke: { points: { x: number; y: number }[]; color: string } | null;
};

type Storage = {
  currentSlide: number;
  presenterId: string | null;
  presenterConnectionId: number | null;
  joined: LiveMap<string, number>;
  slideOrder: string | null;
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string; role: string };
};

type RoomEvent =
  | { type: 'CONFETTI'; seed: number }
  | { type: 'STROKE_DONE'; points: { x: number; y: number }[]; color: string };

const client = createClient({
  publicApiKey: import.meta.env.VITE_LIVEBLOCKS_PUBLIC_KEY,
});

export const {
  RoomProvider,
  useMyPresence,
  useUpdateMyPresence,
  useStorage,
  useMutation,
  useOthers,
  useSelf,
  useBroadcastEvent,
  useEventListener,
} = createRoomContext<Presence, Storage, UserMeta, RoomEvent>(client);
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` — TypeScript will error if any consumer of the removed `Stroke` type or `strokes` storage key still references them. If errors appear, they'll point to the exact files to fix (likely DrawingCanvas.jsx which will be rewritten in Task 4 anyway — check if the error is only there).

- [ ] **Step 3: Commit**

```bash
git add src/liveblocks.config.ts
git commit -m "feat: update Liveblocks types for ephemeral drawing"
```

---

### Task 2: Update ViewerPage initialPresence and initialStorage

**Files:**
- Modify: `src/components/ViewerPage.jsx`

- [ ] **Step 1: Replace the full contents of `src/components/ViewerPage.jsx`**

```jsx
import { useParams } from 'react-router-dom';
import { LiveMap } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();

  return (
    <RoomProvider
      id={`deck-${slug}-v2`}
      initialPresence={{
        cursor: null,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
        avatar: user.user_metadata?.avatar_url || '',
        role: '',
        currentStroke: null,
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        presenterConnectionId: null,
        joined: new LiveMap([]),
        slideOrder: null,
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` with no errors

- [ ] **Step 3: Commit**

```bash
git add src/components/ViewerPage.jsx
git commit -m "feat: add currentStroke to presence, remove strokes from storage"
```

---

### Task 3: Update DrawingCanvas props in Viewer.jsx

**Files:**
- Modify: `src/components/Viewer.jsx`

- [ ] **Step 1: Find the DrawingCanvas line (around line 376)**

Current:
```jsx
<DrawingCanvas activeSlide={active} isParticipant={isParticipant} />
```

Replace with:
```jsx
<DrawingCanvas
  activeSlide={active}
  isFullscreen={isFullscreen}
  userName={user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Anonymous'}
/>
```

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` (DrawingCanvas.jsx will be rewritten in Task 4 — TypeScript/prop errors from this file are fine for now; JS build errors are not)

- [ ] **Step 3: Commit**

```bash
git add src/components/Viewer.jsx
git commit -m "feat: update DrawingCanvas props for ephemeral drawing"
```

---

### Task 4: Rewrite DrawingCanvas.jsx

**Files:**
- Rewrite: `src/components/DrawingCanvas.jsx`

- [ ] **Step 1: Replace the full contents of `src/components/DrawingCanvas.jsx`**

```jsx
import { useRef, useEffect, useState } from 'react';
import { useOthers, useUpdateMyPresence, useBroadcastEvent, useEventListener } from '../liveblocks.config';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
const FADE_DELAY    = 1000;  // ms opaque after stroke completes
const FADE_DURATION = 2000;  // ms to fade out (total lifetime = 3s)

function getUserColor(name) {
  return PALETTE[(name || '').charCodeAt(0) % PALETTE.length];
}

function chaikin(pts, iterations = 2) {
  if (pts.length < 3) return pts;
  let result = pts;
  for (let iter = 0; iter < iterations; iter++) {
    const out = [result[0]];
    for (let i = 0; i < result.length - 1; i++) {
      const p0 = result[i], p1 = result[i + 1];
      out.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      out.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
    }
    out.push(result[result.length - 1]);
    result = out;
  }
  return result;
}

function drawStroke(ctx, pts, color, alpha, w, h) {
  const smoothed = chaikin(pts);
  if (smoothed.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(smoothed[0].x * w, smoothed[0].y * h);
  for (let i = 1; i < smoothed.length; i++) {
    ctx.lineTo(smoothed[i].x * w, smoothed[i].y * h);
  }
  ctx.stroke();
  ctx.restore();
}

export default function DrawingCanvas({ activeSlide, isFullscreen, userName }) {
  const canvasRef          = useRef(null);
  const isDrawingRef       = useRef(false);
  const currentPointsRef   = useRef([]);
  const fadingStrokesRef   = useRef([]); // [{ points, color, startedAt }]
  const othersRef          = useRef([]);
  const drawModeRef        = useRef(false);
  const [drawMode, setDrawMode] = useState(false);

  const color          = getUserColor(userName);
  const others         = useOthers();
  const updateMyPresence = useUpdateMyPresence();
  const broadcastEvent   = useBroadcastEvent();

  // Keep othersRef in sync for RAF loop
  useEffect(() => { othersRef.current = others; }, [others]);

  // Clear on slide change
  useEffect(() => {
    fadingStrokesRef.current = [];
    currentPointsRef.current = [];
    updateMyPresence({ currentStroke: null });
  }, [activeSlide, updateMyPresence]);

  // Receive completed strokes from all clients (including self via broadcast)
  useEventListener(({ event }) => {
    if (event.type !== 'STROKE_DONE') return;
    fadingStrokesRef.current.push({
      points: event.points,
      color: event.color,
      startedAt: Date.now(),
    });
  });

  // Resize canvas to fill container
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // RAF render loop — runs once, reads all state from refs
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId;

    const render = () => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const now = Date.now();

      // Others' in-progress strokes
      for (const other of othersRef.current) {
        const s = other.presence?.currentStroke;
        if (!s?.points?.length) continue;
        const otherColor = getUserColor(other.presence?.name || '');
        drawStroke(ctx, s.points, otherColor, 1, w, h);
      }

      // Own in-progress stroke
      if (currentPointsRef.current.length >= 2) {
        drawStroke(ctx, currentPointsRef.current, color, 1, w, h);
      }

      // Fading completed strokes
      fadingStrokesRef.current = fadingStrokesRef.current.filter(({ points, color: c, startedAt }) => {
        const age = now - startedAt;
        if (age >= FADE_DELAY + FADE_DURATION) return false;
        const alpha = Math.max(0, 1 - Math.max(0, age - FADE_DELAY) / FADE_DURATION);
        drawStroke(ctx, points, c, alpha, w, h);
        return true;
      });

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [color]); // color is stable (derived from userName)

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const startDraw = (e) => {
    if (!drawModeRef.current) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];
  };

  const onMouseMove = (e) => {
    if (!isDrawingRef.current) return;
    currentPointsRef.current.push(getPoint(e));
    // Throttle: broadcast presence every 2nd point
    if (currentPointsRef.current.length % 2 === 0) {
      updateMyPresence({ currentStroke: { points: currentPointsRef.current, color } });
    }
  };

  const endDraw = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = currentPointsRef.current;
    if (pts.length >= 2) {
      // Broadcast to all (including self via useEventListener)
      broadcastEvent({ type: 'STROKE_DONE', points: pts, color });
    }
    currentPointsRef.current = [];
    updateMyPresence({ currentStroke: null });
  };

  const toggleDraw = () => {
    const next = !drawModeRef.current;
    drawModeRef.current = next;
    setDrawMode(next);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onMouseDown={startDraw}
        onMouseMove={onMouseMove}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          pointerEvents: drawMode ? 'auto' : 'none',
          cursor: drawMode ? 'crosshair' : 'default',
        }}
      />
      {isFullscreen && (
        <button
          onClick={toggleDraw}
          title={drawMode ? 'Stop drawing' : 'Draw'}
          style={{
            position: 'absolute', bottom: 16, right: 16, zIndex: 10,
            width: 36, height: 36, borderRadius: 8, border: 'none',
            background: drawMode ? color : 'rgba(255,255,255,0.12)',
            color: drawMode ? '#fff' : 'rgba(255,255,255,0.7)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'background 150ms ease, color 150ms ease',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M11.5 2.5a1.414 1.414 0 0 1 2 2L5 13H3v-2L11.5 2.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      )}
    </>
  );
}
```

**Note on Liveblocks broadcasts:** `useBroadcastEvent` does NOT deliver back to the sender — `useEventListener` only fires on OTHER clients. That's why `endDraw` both broadcasts AND pushes to `fadingStrokesRef` locally. Do not change this pattern.

- [ ] **Step 2: Verify build passes**

Run: `npm run build`
Expected: `✓ built in` with no errors

- [ ] **Step 3: Commit**

```bash
git add src/components/DrawingCanvas.jsx
git commit -m "feat: rewrite DrawingCanvas with ephemeral presence-based synced drawing"
```
