# Co-Presenter Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add co-presenter join flow where copresenter/admin users can join an active session and get full bidirectional slide/drawing sync, with automatic presenter promotion on disconnect.

**Architecture:** Role embedded in Liveblocks JWT via edge function. `joined: LiveMap<userId, timestamp>` in Liveblocks Storage tracks co-presenters persistently (survives reconnect). Any `isParticipant` (presenter or joined) can mutate shared state. Auto-promote picks the earliest-joined co-presenter when presenter goes offline.

**Tech Stack:** React 18, Liveblocks v2 (`LiveMap`, `LiveList`), Supabase Edge Function (Deno), Supabase service role for `presentation_users` query.

---

## File Map

**Modify:**
- `supabase/functions/liveblocks-auth/index.ts` — add `role` from `presentation_users` to `userInfo`
- `src/liveblocks.config.ts` — add `LiveMap` import, `joined` to Storage type, `role` to UserMeta
- `src/components/ViewerPage.jsx` — add `joined: new LiveMap({})` to `initialStorage`
- `src/components/Viewer.jsx` — full session logic rewrite: new mutations, `isParticipant`, auto-promote, new `SessionControl` props
- `src/components/DrawingCanvas.jsx` — rename `isPresenter` prop to `isParticipant`

---

### Task 1: Edge function — embed role in Liveblocks userInfo

**Files:**
- Modify: `supabase/functions/liveblocks-auth/index.ts`

- [ ] **Step 1: Update the edge function to read role from `presentation_users`**

Replace the entire contents of `supabase/functions/liveblocks-auth/index.ts`:

```ts
import { createClient } from 'npm:@supabase/supabase-js@^2';
import { Liveblocks } from 'npm:@liveblocks/node@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const liveblocks = new Liveblocks({
  secret: Deno.env.get('LIVEBLOCKS_SECRET')!,
});

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) {
    return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  }

  const { data: { user }, error } = await supabase.auth.getUser(jwt);
  if (error || !user) {
    return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  }

  const name = user.user_metadata?.full_name
    || user.email?.split('@')[0]
    || 'Anonymous';
  const avatar = user.user_metadata?.avatar_url || '';

  // Read role from presentation_users; default to 'viewer' if not found
  const { data: pu } = await supabase
    .from('presentation_users')
    .select('role')
    .eq('id', user.id)
    .single();
  const role: string = pu?.role ?? 'viewer';

  const { body } = await liveblocks.identifyUser(
    { userId: user.id },
    { userInfo: { name, avatar, role } }
  );

  return new Response(body, {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
```

- [ ] **Step 2: Deploy the edge function**

```bash
npx supabase functions deploy liveblocks-auth --project-ref pppfjhtsbhzdarcrlymt
```

Expected: `Deployed Function liveblocks-auth`

- [ ] **Step 3: Commit**

```bash
cd "/Users/loziankom/DesignTeam Dropbox/Product Design Team/UI/Prototypes/Web/Hily Presentation"
git add supabase/functions/liveblocks-auth/index.ts
git commit -m "feat: embed user role in liveblocks userinfo via edge function"
```

---

### Task 2: Liveblocks config + ViewerPage — add LiveMap to types and storage

**Files:**
- Modify: `src/liveblocks.config.ts`
- Modify: `src/components/ViewerPage.jsx`

- [ ] **Step 1: Update `src/liveblocks.config.ts`**

Replace the entire file:

```ts
import { createClient, LiveList, LiveMap } from '@liveblocks/client';
import { createRoomContext } from '@liveblocks/react';
import { supabase } from './lib/supabase';

export type Stroke = {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  slideIndex: number;
};

type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
};

type Storage = {
  currentSlide: number;
  presenterId: string | null;
  joined: LiveMap<string, number>; // userId → joinTimestamp (ms)
  strokes: LiveList<Stroke>;
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string; role: string };
};

type RoomEvent = { type: 'CONFETTI'; seed: number };

const client = createClient({
  authEndpoint: async (room) => {
    const { data: { session } } = await supabase.auth.getSession();
    const resp = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/liveblocks-auth`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ room }),
      }
    );
    return resp.json();
  },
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

- [ ] **Step 2: Update `src/components/ViewerPage.jsx`**

Replace the entire file:

```jsx
import { useParams } from 'react-router-dom';
import { LiveList, LiveMap } from '@liveblocks/client';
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
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        joined: new LiveMap([]),
        strokes: new LiveList([]),
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/liveblocks.config.ts src/components/ViewerPage.jsx
git commit -m "feat: add LiveMap joined to liveblocks storage type and initial state"
```

---

### Task 3: DrawingCanvas — allow any participant to draw

**Files:**
- Modify: `src/components/DrawingCanvas.jsx`

- [ ] **Step 1: Replace `isPresenter` prop with `isParticipant` throughout**

Replace the entire file:

```jsx
import { useRef, useEffect, useCallback, useState } from 'react';
import { useStorage, useMutation } from '../liveblocks.config';

export default function DrawingCanvas({ activeSlide, isParticipant }) {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef([]);
  const [drawMode, setDrawMode] = useState(false);

  const strokes = useStorage((root) => root.strokes);

  const addStroke = useMutation(({ storage }, stroke) => {
    storage.get('strokes').push(stroke);
  }, []);

  const clearStrokes = useMutation(({ storage }) => {
    storage.get('strokes').clear();
  }, []);

  // Re-render all strokes when storage changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !strokes) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    strokes
      .filter((s) => s.slideIndex === activeSlide)
      .forEach((stroke) => {
        if (stroke.points.length < 2) return;
        ctx.beginPath();
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height);
        }
        ctx.stroke();
      });
  }, [strokes, activeSlide]);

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

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const startDraw = useCallback((e) => {
    if (!drawMode || !isParticipant) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];
  }, [drawMode, isParticipant]);

  const draw = useCallback((e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const point = getPoint(e);
    const pts = currentPointsRef.current;
    currentPointsRef.current.push(point);

    if (pts.length >= 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#FF6B9D';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.moveTo(pts[pts.length - 1].x * canvas.width, pts[pts.length - 1].y * canvas.height);
      ctx.lineTo(point.x * canvas.width, point.y * canvas.height);
      ctx.stroke();
    }
  }, []);

  const endDraw = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = currentPointsRef.current;
    if (pts.length > 1) {
      addStroke({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        points: pts,
        color: '#FF6B9D',
        width: 3,
        slideIndex: activeSlide,
      });
    }
    currentPointsRef.current = [];
  }, [addStroke, activeSlide]);

  return (
    <>
      <canvas
        ref={canvasRef}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          pointerEvents: drawMode && isParticipant ? 'auto' : 'none',
          cursor: drawMode && isParticipant ? 'crosshair' : 'default',
        }}
      />
      {isParticipant && (
        <div style={{
          position: 'absolute', bottom: 16, right: 16,
          display: 'flex', gap: 8, zIndex: 10,
        }}>
          <button
            onClick={() => setDrawMode((d) => !d)}
            style={{
              padding: '6px 14px', border: 'none', borderRadius: 6, fontSize: 13,
              background: drawMode ? '#FF6B9D' : '#2a2a2a',
              color: drawMode ? '#fff' : '#888', cursor: 'pointer',
            }}
          >
            ✏️ {drawMode ? 'Drawing' : 'Draw'}
          </button>
          <button
            onClick={clearStrokes}
            style={{
              padding: '6px 14px', border: 'none', borderRadius: 6,
              background: '#2a2a2a', color: '#666', cursor: 'pointer', fontSize: 13,
            }}
          >
            Clear
          </button>
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/DrawingCanvas.jsx
git commit -m "feat: allow any participant (presenter or co-presenter) to draw"
```

---

### Task 4: Viewer.jsx — full session logic

**Files:**
- Modify: `src/components/Viewer.jsx`

This is the largest change. We replace the old single-presenter model with participant-aware session logic and auto-promote.

- [ ] **Step 1: Update state declarations — remove `hasJoined`, add `joined` from storage**

Find and replace this block (lines 17–21 area, state declarations at top of `Viewer`):

**Remove:**
```js
const [hasJoined,   setHasJoined]   = useState(false);
```

**Add after `const [slideOrder, setSlideOrder] = useState(() => loadSavedOrder(slug));`:**
```js
// joined is read from Liveblocks Storage — no local state needed
```

- [ ] **Step 2: Update Liveblocks storage reads — add `joined`**

Find:
```js
const currentSlide = useStorage((root) => root.currentSlide);
const presenterId  = useStorage((root) => root.presenterId);
const self   = useSelf();
const others = useOthers();

const isPresenter   = !!presenterId && self?.id === presenterId;
const sessionActive = !!presenterId;
```

Replace with:
```js
const currentSlide = useStorage((root) => root.currentSlide);
const presenterId  = useStorage((root) => root.presenterId);
const joined       = useStorage((root) => root.joined);
const self         = useSelf();
const others       = useOthers();

const isPresenter   = !!presenterId && self?.id === presenterId;
const isJoined      = !!self?.id && (joined?.has(self.id) ?? false);
const isParticipant = isPresenter || isJoined;
const canJoin       = ['admin', 'copresenter'].includes(self?.info?.role ?? '');
const sessionActive = !!presenterId;
```

- [ ] **Step 3: Replace mutations**

Find:
```js
const goToSlide = useMutation(({ storage }, index) => {
  storage.set('currentSlide', index);
}, []);

const claimPresenter = useMutation(({ storage }, userId) => {
  storage.set('presenterId', userId);
}, []);

const endPresentation = useMutation(({ storage }) => {
  storage.set('presenterId', null);
}, []);
```

Replace with:
```js
const goToSlide = useMutation(({ storage }, index) => {
  storage.set('currentSlide', index);
}, []);

// Start: claim presenter role and clear any previous co-presenters
const startPresentation = useMutation(({ storage }) => {
  storage.set('presenterId', user.id);
  storage.get('joined').clear();
}, [user.id]);

// Join: add self to joined map with current timestamp
const joinSession = useMutation(({ storage }) => {
  storage.get('joined').set(user.id, Date.now());
}, [user.id]);

// Leave: remove self from joined map
const leaveSession = useMutation(({ storage }) => {
  storage.get('joined').delete(user.id);
}, [user.id]);

// End: clear presenter and all co-presenters
const endPresentation = useMutation(({ storage }) => {
  storage.set('presenterId', null);
  storage.get('joined').clear();
}, []);

// Promote: self becomes presenter (called only by the winning co-presenter)
const promote = useMutation(({ storage }) => {
  storage.set('presenterId', user.id);
  storage.get('joined').delete(user.id);
}, [user.id]);
```

- [ ] **Step 4: Update keyboard navigation to use `isParticipant`**

Find:
```js
  const handler = (e) => {
    if (document.activeElement?.tagName === 'IFRAME') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
      const next = Math.min(localSlide + 1, slideCount - 1);
      if (next !== localSlide) { e.preventDefault(); goToSlide(next); }
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      const prev = Math.max(localSlide - 1, 0);
      if (prev !== localSlide) { e.preventDefault(); goToSlide(prev); }
    }
  };
```

The `useEffect` guard is `if (!isPresenter) return;` — change it to:

Find:
```js
  useEffect(() => {
    if (!isPresenter) return;
```

Replace with:
```js
  useEffect(() => {
    if (!isParticipant) return;
```

- [ ] **Step 5: Update `handleSlideChange` to use `isParticipant`**

Find:
```js
  const handleSlideChange = useCallback((idx) => {
    setLocalSlide(idx);
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);
```

Replace with:
```js
  const handleSlideChange = useCallback((idx) => {
    setLocalSlide(idx);
    if (isParticipant) goToSlide(idx);
  }, [isParticipant, goToSlide]);
```

- [ ] **Step 6: Update `handleSelect` to use `isParticipant`**

Find:
```js
  const handleSelect = useCallback((idx) => {
    setLocalSlide(idx);
    frameRef.current?.goTo(idx);
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);
```

Replace with:
```js
  const handleSelect = useCallback((idx) => {
    setLocalSlide(idx);
    frameRef.current?.goTo(idx);
    if (isParticipant) goToSlide(idx);
  }, [isParticipant, goToSlide]);
```

- [ ] **Step 7: Update `handleReorder` to use `isParticipant`**

Find:
```js
  const handleReorder = useCallback((newOrder, newActivePos) => {
    frameRef.current?.reorder(newOrder);
    setSlideOrder(newOrder);
    localStorage.setItem(`deck-order:${slug}`, JSON.stringify(newOrder));
    setLocalSlide(newActivePos);
    if (isPresenter) goToSlide(newActivePos);
  }, [isPresenter, goToSlide, slug]);
```

Replace with:
```js
  const handleReorder = useCallback((newOrder, newActivePos) => {
    frameRef.current?.reorder(newOrder);
    setSlideOrder(newOrder);
    localStorage.setItem(`deck-order:${slug}`, JSON.stringify(newOrder));
    setLocalSlide(newActivePos);
    if (isParticipant) goToSlide(newActivePos);
  }, [isParticipant, goToSlide, slug]);
```

- [ ] **Step 8: Update `handleStartPresentation` and remove `handleTakeControl`**

Find:
```js
  const handleStartPresentation = () => {
    containerRef.current?.requestFullscreen?.().catch(() => {});
    claimPresenter(user.id);
    setHasJoined(true);
  };

  const handleTakeControl = () => {
    claimPresenter(user.id);
    setHasJoined(true);
  };
```

Replace with:
```js
  const handleStartPresentation = () => {
    containerRef.current?.requestFullscreen?.().catch(() => {});
    startPresentation();
  };

  const handleJoin = () => {
    joinSession();
  };

  const handleLeave = () => {
    leaveSession();
  };
```

- [ ] **Step 9: Add auto-promote `useEffect` (after the existing useEffects block)**

Add after the `useEffect` that handles `dragging !== null` body class (or after any existing effects):

```js
  // Auto-promote: if presenter goes offline, first co-presenter takes over
  useEffect(() => {
    if (!presenterId || !sessionActive) return;
    const presenterOnline =
      self?.id === presenterId ||
      others.some(o => o.id === presenterId);
    if (presenterOnline || !isJoined) return;

    // Deterministic: sort joined entries by timestamp ascending, pick first
    const entries = [...(joined?.entries() ?? [])]
      .sort(([, a], [, b]) => a - b);
    const nextPresenterId = entries[0]?.[0];

    // Only the elected co-presenter writes to storage
    if (nextPresenterId === self?.id) {
      promote();
    }
  }, [presenterId, sessionActive, others, joined, self, isJoined, promote]);
```

- [ ] **Step 10: Update `navPrev` / `navNext` to use `isParticipant`**

Find:
```js
  const navPrev = () => { if (!isPresenter) return; const p = Math.max(active - 1, 0); if (p !== active) goToSlide(p); };
  const navNext = () => { if (!isPresenter) return; const n = Math.min(active + 1, total - 1); if (n !== active) goToSlide(n); };
```

Replace with:
```js
  const navPrev = () => { if (!isParticipant) return; const p = Math.max(active - 1, 0); if (p !== active) goToSlide(p); };
  const navNext = () => { if (!isParticipant) return; const n = Math.min(active + 1, total - 1); if (n !== active) goToSlide(n); };
```

- [ ] **Step 11: Update `DrawingCanvas` prop in JSX**

Find:
```jsx
<DrawingCanvas activeSlide={active} isPresenter={isPresenter} />
```

Replace with:
```jsx
<DrawingCanvas activeSlide={active} isParticipant={isParticipant} />
```

- [ ] **Step 12: Update `SessionControl` usage in JSX**

Find:
```jsx
            <SessionControl
              sessionActive={sessionActive}
              isPresenter={isPresenter}
              hasJoined={hasJoined}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={() => setHasJoined(true)}
              onTakeControl={handleTakeControl}
              onEnd={endPresentation}
            />
```

Replace with:
```jsx
            <SessionControl
              sessionActive={sessionActive}
              isPresenter={isPresenter}
              isJoined={isJoined}
              canJoin={canJoin}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={handleJoin}
              onLeave={handleLeave}
              onEnd={endPresentation}
            />
```

- [ ] **Step 13: Rewrite the `SessionControl` component**

Find and replace the entire `SessionControl` function (currently at the bottom of `Viewer.jsx`):

```jsx
function SessionControl({ sessionActive, isPresenter, isJoined, canJoin, presenterName, onStart, onJoin, onLeave, onEnd }) {
  // No active session — only copresenter/admin can start
  if (!sessionActive) {
    if (!canJoin) return null;
    return (
      <TopBarButton onClick={onStart} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 1.5L8.5 5L2 8.5V1.5Z" fill="currentColor"/>
        </svg>
        Start presentation
      </TopBarButton>
    );
  }

  // I am the presenter
  if (isPresenter) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 10px', background: `${t.accent}18`, border: `1px solid ${t.accent}30`, borderRadius: t.r.md }}>
          <LiveDot />
          <span style={{ fontSize: 11, fontWeight: 600, color: t.accent, letterSpacing: '0.04em' }}>Presenting</span>
        </div>
        <TopBarButton onClick={onEnd}>End</TopBarButton>
      </div>
    );
  }

  // I have joined as co-presenter
  if (isJoined) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px', background: t.surface2, border: `1px solid ${t.border}`, borderRadius: t.r.md }}>
          <div style={{ width: 5, height: 5, borderRadius: '50%', background: t.accent }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: t.textSub, letterSpacing: '0.04em' }}>Co-presenter</span>
        </div>
        <TopBarButton onClick={onLeave}>Leave</TopBarButton>
      </div>
    );
  }

  // Session active, I can join (copresenter/admin role)
  if (canJoin) {
    return (
      <TopBarButton onClick={onJoin} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M3.5 1.5H2a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h1.5M6.5 7L8.5 5 6.5 3M8.5 5H4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Join {presenterName ? `${presenterName}'s session` : 'session'}
      </TopBarButton>
    );
  }

  // Pure viewer — no controls
  return null;
}
```

- [ ] **Step 14: Commit**

```bash
git add src/components/Viewer.jsx
git commit -m "feat: co-presenter session — join/leave, isParticipant sync, auto-promote"
```

---

### Task 5: Deploy and verify

- [ ] **Step 1: Build to check for TypeScript/import errors**

```bash
cd "/Users/loziankom/DesignTeam Dropbox/Product Design Team/UI/Prototypes/Web/Hily Presentation"
npm run build
```

Expected: build completes without errors. If TypeScript errors on `joined?.entries()` or `LiveMap` methods, check that `src/liveblocks.config.ts` exports `LiveMap` and that `joined` type is `LiveMap<string, number>`.

- [ ] **Step 2: Deploy to Vercel**

```bash
vercel --prod 2>&1 | tail -5
```

Expected: `Aliased: https://hily-presentation.vercel.app`

- [ ] **Step 3: Verify — start session**

1. Open `https://hily-presentation.vercel.app/viewer/<any-slug>` as a copresenter/admin user
2. Click "Start presentation" → badge "Presenting" appears, "End" button visible
3. Open same URL in a second tab as another copresenter/admin user
4. Second tab shows "Join [Name]'s session" button
5. Click "Join" → second tab shows "Co-presenter" badge + "Leave" button

- [ ] **Step 4: Verify — bidirectional sync**

1. In Tab 1 (presenter), navigate to slide 3 → Tab 2 follows immediately
2. In Tab 2 (co-presenter), navigate to slide 5 → Tab 1 follows immediately
3. In Tab 1, draw on the canvas → strokes appear in Tab 2 in real time
4. In Tab 2, draw on the canvas → strokes appear in Tab 1 in real time

- [ ] **Step 5: Verify — auto-promote**

1. Tab 1 (presenter), Tab 2 (co-presenter) both connected
2. Close Tab 1 (presenter disconnects)
3. Wait ~5 seconds (Liveblocks presence timeout)
4. Tab 2 automatically shows "Presenting" badge — no manual action needed
5. Tab 2 can now navigate slides normally

- [ ] **Step 6: Verify — viewer cannot start session**

1. Open URL as a user with `role = 'viewer'` (or no entry in `presentation_users`)
2. No "Start presentation" or "Join" button visible
3. Slides follow the presenter automatically

- [ ] **Step 7: Final commit**

```bash
git add .
git commit -m "feat: complete co-presenter session with bidirectional sync and auto-promote"
```
