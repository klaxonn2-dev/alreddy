# Liveblocks + React Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace broken vanilla JS sync code with Liveblocks CRDT-based real-time sync in a Vite + React app.

**Architecture:** React SPA (Vite) handles routing and UI. Liveblocks provides real-time Storage (slide position, strokes) and Presence (cursors, avatars) via CRDT — no polling, no race conditions. Supabase stays for Google OAuth only.

**Tech Stack:** React 18, Vite 5, @liveblocks/client + @liveblocks/react v2, @supabase/supabase-js v2, react-router-dom v6, Deno (Supabase Edge Function for Liveblocks auth token)

---

## File Map

**Create:**
- `package.json`
- `index.html` (project root — Vite entry)
- `vite.config.js`
- `.env` (gitignored)
- `.env.example`
- `src/main.jsx`
- `src/App.jsx`
- `src/liveblocks.config.ts`
- `src/lib/supabase.js`
- `src/components/DeckList.jsx`
- `src/components/ViewerPage.jsx`
- `src/components/Viewer.jsx`
- `src/components/SlideFrame.jsx`
- `src/components/Thumbnails.jsx`
- `src/components/PresenceBar.jsx`
- `src/components/CursorOverlay.jsx`
- `src/components/DrawingCanvas.jsx`
- `supabase/functions/liveblocks-auth/index.ts`

**Modify:**
- `vercel.json` — Vite build output + SPA rewrites
- `.gitignore` — add `.env`, `node_modules/`, `dist/`

**Delete from public/ (replaced by React):**
- `public/index.html`
- `public/viewer.html`

**Keep untouched:**
- `public/decks/*.html` — slide deck HTMLs, served as static files
- `public/fonts/`, `public/Illustrations/`, `public/logo.png`, `public/iPhone15pro_Mockup.png`
- `public/admin.html`, `public/deck-renderer.html`
- `public/slide-styles.css`, `public/slide-templates.js`

---

### Task 1: Vite + React scaffold

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `vite.config.js`
- Create: `src/main.jsx`
- Create: `.env.example`
- Modify: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "hily-presentation",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@liveblocks/client": "^2.0.0",
    "@liveblocks/react": "^2.0.0",
    "@supabase/supabase-js": "^2.0.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "react-router-dom": "^6.0.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.0.0",
    "vite": "^5.0.0"
  }
}
```

- [ ] **Step 2: Create root index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Hily Presentations</title>
    <link rel="icon" href="/logo.png" type="image/png" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body { background: #111; font-family: system-ui, sans-serif; color: #fff; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 3: Create vite.config.js**

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
});
```

`publicDir: 'public'` copies `public/decks/`, `public/fonts/` etc. into `dist/` unchanged.

- [ ] **Step 4: Create src/main.jsx**

```jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 5: Create .env.example**

```
VITE_SUPABASE_URL=https://pppfjhtsbhzdarcrlymt.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here
VITE_LIVEBLOCKS_PUBLIC_KEY=pk_dev_your_liveblocks_public_key_here
```

- [ ] **Step 6: Update .gitignore**

Replace contents of `.gitignore` with:
```
.env
.env.local
node_modules/
dist/
.DS_Store
```

- [ ] **Step 7: Install dependencies**

```bash
npm install
```

Expected: `added N packages in Xs`

- [ ] **Step 8: Verify dev server starts**

```bash
npm run dev
```

Expected: `VITE v5.x.x  ready in NNNms` and `http://localhost:5173` — will show blank page (App.jsx doesn't exist yet). That's expected.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json index.html vite.config.js src/main.jsx .env.example .gitignore
git commit -m "feat: init vite + react scaffold"
```

---

### Task 2: Update vercel.json + remove replaced static files

**Files:**
- Modify: `vercel.json`
- Delete: `public/index.html`
- Delete: `public/viewer.html`

- [ ] **Step 1: Replace vercel.json entirely**

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [
    { "source": "/decks/(.*)", "destination": "/decks/$1" },
    { "source": "/((?!decks|fonts|Illustrations|admin|deck-renderer|slide-styles|slide-templates|logo|iPhone).*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/decks/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600, s-maxage=86400" }]
    },
    {
      "source": "/fonts/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    }
  ]
}
```

The second rewrite sends all non-static routes to `index.html` so React Router can handle `/viewer/:slug`.

- [ ] **Step 2: Delete public/index.html**

```bash
rm "public/index.html"
```

- [ ] **Step 3: Delete public/viewer.html**

```bash
rm "public/viewer.html"
```

- [ ] **Step 4: Commit**

```bash
git add vercel.json
git rm public/index.html public/viewer.html
git commit -m "chore: update vercel.json for vite build, remove replaced html files"
```

---

### Task 3: Supabase client + Liveblocks account

**Files:**
- Create: `src/lib/supabase.js`
- Create: `.env`

- [ ] **Step 1: Create Liveblocks account**

Go to https://liveblocks.io → sign up → create a project named `hily-presentation`. Copy:
- **Public key** (starts with `pk_dev_`) → for client
- **Secret key** (starts with `sk_dev_`) → for Edge Function

- [ ] **Step 2: Create .env** (never commit this file)

```
VITE_SUPABASE_URL=https://pppfjhtsbhzdarcrlymt.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_zrAjj6hJqV2taurE3FSK-w_Zj57i2wk
VITE_LIVEBLOCKS_PUBLIC_KEY=pk_dev_YOUR_KEY_HERE
```

- [ ] **Step 3: Create src/lib/supabase.js**

```js
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/supabase.js .env.example
git commit -m "feat: add supabase client module"
```

Note: `.env` is gitignored — do not commit it.

---

### Task 4: Liveblocks config + types

**Files:**
- Create: `src/liveblocks.config.ts`

- [ ] **Step 1: Create src/liveblocks.config.ts**

```ts
import { createClient, LiveList } from '@liveblocks/client';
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
  presenterId: string;
  strokes: LiveList<Stroke>;
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string };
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

- [ ] **Step 2: Commit**

```bash
git add src/liveblocks.config.ts
git commit -m "feat: add liveblocks client config and room types"
```

---

### Task 5: Supabase Edge Function — liveblocks-auth

**Files:**
- Create: `supabase/functions/liveblocks-auth/index.ts`

- [ ] **Step 1: Create supabase/functions/liveblocks-auth/index.ts**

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

  const { body } = await liveblocks.identifyUser(
    { userId: user.id },
    { userInfo: { name, avatar } }
  );

  return new Response(body, {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
```

- [ ] **Step 2: Set LIVEBLOCKS_SECRET in Supabase Dashboard**

Go to **Supabase Dashboard → Project Settings → Edge Functions → Secrets** and add:
- Key: `LIVEBLOCKS_SECRET`
- Value: your `sk_dev_...` key from Liveblocks

- [ ] **Step 3: Deploy the edge function**

```bash
npx supabase functions deploy liveblocks-auth --project-ref pppfjhtsbhzdarcrlymt
```

Expected: `Deployed Function liveblocks-auth`

- [ ] **Step 4: Test the edge function**

Get a Supabase JWT: open the app in browser → DevTools → Network → any Supabase request → copy `Authorization: Bearer ...` value.

```bash
curl -X POST \
  https://pppfjhtsbhzdarcrlymt.supabase.co/functions/v1/liveblocks-auth \
  -H "Authorization: Bearer YOUR_JWT_HERE" \
  -H "Content-Type: application/json" \
  -d '{"room": "deck-test"}'
```

Expected response: `{"token":"ey..."}` — a Liveblocks JWT.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/liveblocks-auth/index.ts
git commit -m "feat: add liveblocks-auth supabase edge function"
```

---

### Task 6: App shell with Supabase auth + routing

**Files:**
- Create: `src/App.jsx`
- Create: `src/components/DeckList.jsx` (placeholder, finalized in Task 12)
- Create: `src/components/ViewerPage.jsx` (placeholder, finalized in Task 8)

- [ ] **Step 1: Create src/App.jsx**

```jsx
import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import DeckList from './components/DeckList';
import ViewerPage from './components/ViewerPage';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = loading

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (user === undefined) {
    return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;
  }

  if (!user || !user.email?.endsWith('@appflame.com')) {
    return <AuthGate />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DeckList user={user} />} />
        <Route path="/viewer/:slug" element={<ViewerPage user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function AuthGate() {
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    setLoading(true);
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { hd: 'appflame.com' },
      },
    });
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 24,
    }}>
      <img src="/logo.png" alt="Hily" style={{ height: 48 }} />
      <button
        onClick={handleSignIn}
        disabled={loading}
        style={{
          padding: '12px 28px', background: '#fff', color: '#111',
          border: 'none', borderRadius: 8, fontSize: 15,
          cursor: loading ? 'default' : 'pointer',
          opacity: loading ? 0.7 : 1,
        }}
      >
        {loading ? 'Redirecting…' : 'Sign in with Google'}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Create src/components/DeckList.jsx** (placeholder)

```jsx
export default function DeckList({ user }) {
  return (
    <div style={{ padding: 40 }}>
      <p style={{ color: '#555' }}>Decks coming in Task 12. Logged in as {user.email}</p>
    </div>
  );
}
```

- [ ] **Step 3: Create src/components/ViewerPage.jsx** (placeholder)

```jsx
import { useParams } from 'react-router-dom';

export default function ViewerPage({ user }) {
  const { slug } = useParams();
  return (
    <div style={{ padding: 40 }}>
      <p style={{ color: '#555' }}>Viewer for: {slug} — coming in Task 7</p>
    </div>
  );
}
```

- [ ] **Step 4: Verify auth flow**

```bash
npm run dev
```

Open `http://localhost:5173` → sign-in button appears → click → Google OAuth → returns to `/` showing "Decks coming in Task 12."

- [ ] **Step 5: Commit**

```bash
git add src/App.jsx src/components/DeckList.jsx src/components/ViewerPage.jsx
git commit -m "feat: add app shell with supabase google auth and routing"
```

---

### Task 7: Viewer layout + SlideFrame

**Files:**
- Create: `src/components/SlideFrame.jsx`
- Create: `src/components/Thumbnails.jsx`
- Create: `src/components/Viewer.jsx`
- Modify: `src/components/ViewerPage.jsx`

- [ ] **Step 1: Create src/components/SlideFrame.jsx**

```jsx
import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

const SlideFrame = forwardRef(function SlideFrame({ slug, onSlideChange, onDeckInfo }, ref) {
  const iframeRef = useRef(null);

  useImperativeHandle(ref, () => ({
    goTo(index) {
      iframeRef.current?.contentWindow?.postMessage({ type: 'goTo', index }, '*');
    },
  }));

  useEffect(() => {
    const handler = (e) => {
      if (e.data?.type === 'slideChanged') {
        const idx = e.data.current ?? e.data.index ?? 0;
        onSlideChange?.(idx);
      }
      if (e.data?.type === 'deckInfo') {
        const count = e.data.count || e.data.total || e.data.slideCount || 0;
        if (count > 0) onDeckInfo?.(count);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onSlideChange, onDeckInfo]);

  return (
    <iframe
      ref={iframeRef}
      src={`/decks/${slug}.html`}
      style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      title={`Deck: ${slug}`}
    />
  );
});

export default SlideFrame;
```

- [ ] **Step 2: Create src/components/Thumbnails.jsx**

```jsx
export default function Thumbnails({ slideCount, activeSlide, onSelect }) {
  return (
    <div style={{
      width: 180, background: '#1a1a1a', overflowY: 'auto', flexShrink: 0,
      display: 'flex', flexDirection: 'column', gap: 4, padding: 8,
      borderRight: '1px solid #2a2a2a',
    }}>
      {Array.from({ length: slideCount }, (_, i) => (
        <div
          key={i}
          onClick={() => onSelect(i)}
          style={{
            padding: '8px 12px', borderRadius: 6, cursor: 'pointer',
            background: i === activeSlide ? '#2a2a2a' : 'transparent',
            color: i === activeSlide ? '#fff' : '#666',
            fontSize: 13, userSelect: 'none',
            borderLeft: i === activeSlide ? '2px solid #AB8CFF' : '2px solid transparent',
          }}
        >
          {i + 1}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Create src/components/Viewer.jsx** (local only — Liveblocks added in Task 8)

```jsx
import { useState, useRef, useCallback } from 'react';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const frameRef = useRef(null);

  const handleSlideChange = useCallback((idx) => {
    setActiveSlide(idx);
  }, []);

  const handleSelect = useCallback((idx) => {
    setActiveSlide(idx);
    frameRef.current?.goTo(idx);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Top bar */}
      <div style={{
        height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
        display: 'flex', alignItems: 'center', padding: '0 16px',
        flexShrink: 0,
      }}>
        <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
      </div>
      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Thumbnails
          slideCount={slideCount}
          activeSlide={activeSlide}
          onSelect={handleSelect}
        />
        <div style={{ flex: 1, position: 'relative' }}>
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Update ViewerPage.jsx to render Viewer**

```jsx
import { useParams } from 'react-router-dom';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();
  return <Viewer slug={slug} user={user} />;
}
```

- [ ] **Step 5: Verify locally**

```bash
npm run dev
```

Navigate to `http://localhost:5173/viewer/product-demo-q2-2026` → deck loads in iframe, thumbnail sidebar populates once deck reports its slide count, clicking thumbnails navigates the iframe.

- [ ] **Step 6: Commit**

```bash
git add src/components/SlideFrame.jsx src/components/Thumbnails.jsx src/components/Viewer.jsx src/components/ViewerPage.jsx
git commit -m "feat: add viewer layout with slide iframe and thumbnails"
```

---

### Task 8: Liveblocks slide sync

**Files:**
- Modify: `src/components/ViewerPage.jsx` — wrap with RoomProvider
- Modify: `src/components/Viewer.jsx` — useStorage for slide sync

- [ ] **Step 1: Update ViewerPage.jsx**

```jsx
import { useParams } from 'react-router-dom';
import { LiveList } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();

  return (
    <RoomProvider
      id={`deck-${slug}`}
      initialPresence={{
        cursor: null,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
        avatar: user.user_metadata?.avatar_url || '',
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: user.id,
        strokes: new LiveList([]),
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
```

`initialStorage` is only used when the room is first created. Subsequent joins use existing room state.

- [ ] **Step 2: Update Viewer.jsx to sync via Liveblocks Storage**

```jsx
import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useUpdateMyPresence } from '../liveblocks.config';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
  const frameRef = useRef(null);

  // Liveblocks Storage — CRDT, auto-syncs across all clients in this room
  const currentSlide = useStorage((root) => root.currentSlide);
  const presenterId = useStorage((root) => root.presenterId);
  const self = useSelf();
  const isPresenter = self?.id === presenterId;

  // Mutations — write to Liveblocks Storage
  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  const takeControl = useMutation(({ storage }) => {
    storage.set('presenterId', user.id);
  }, [user.id]);

  // When Storage currentSlide changes → tell iframe
  useEffect(() => {
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide]);

  // When iframe navigates locally (keyboard/swipe in fullscreen) and we're presenter → sync out
  const handleSlideChange = useCallback((idx) => {
    if (isPresenter) {
      goToSlide(idx);
    }
  }, [isPresenter, goToSlide]);

  // Only presenter can change slides via thumbnails
  const handleSelect = useCallback((idx) => {
    if (!isPresenter) return;
    goToSlide(idx);
  }, [isPresenter, goToSlide]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Top bar */}
      <div style={{
        height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px', flexShrink: 0,
      }}>
        <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
        {!isPresenter && (
          <button
            onClick={takeControl}
            style={{
              padding: '6px 14px', background: '#AB8CFF', color: '#fff',
              border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13,
            }}
          >
            Take control
          </button>
        )}
      </div>
      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Thumbnails
          slideCount={slideCount}
          activeSlide={currentSlide ?? 0}
          onSelect={handleSelect}
        />
        <div style={{ flex: 1, position: 'relative' }}>
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Test sync with two browser tabs**

```bash
npm run dev
```

1. Open `http://localhost:5173/viewer/product-demo-q2-2026` in Tab 1 (sign in)
2. Open same URL in Tab 2 (sign in with a different account or same)
3. Click thumbnail in Tab 1 → Tab 2 follows within 100ms, no polling, no manual sync
4. In Tab 2, click "Take control" → Tab 2 is now presenter
5. Navigate in Tab 2 → Tab 1 follows

- [ ] **Step 4: Commit**

```bash
git add src/components/ViewerPage.jsx src/components/Viewer.jsx
git commit -m "feat: liveblocks slide sync — crdt storage replaces all manual sync code"
```

---

### Task 9: Presence bar

**Files:**
- Create: `src/components/PresenceBar.jsx`
- Modify: `src/components/Viewer.jsx`

- [ ] **Step 1: Create src/components/PresenceBar.jsx**

```jsx
import { useOthers, useSelf } from '../liveblocks.config';

function Avatar({ name, avatar, isYou }) {
  const COLORS = ['#AB8CFF', '#F26845', '#D9F449', '#FF8ECA', '#5AC8F5'];
  const color = COLORS[(name || '').charCodeAt(0) % COLORS.length];
  const initials = (name || '?').charAt(0).toUpperCase();

  return (
    <div
      title={isYou ? `${name} (you)` : name}
      style={{
        width: 28, height: 28, borderRadius: '50%',
        background: color, border: `2px solid ${isYou ? '#fff' : '#1a1a1a'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 600, color: '#fff',
        marginLeft: -6, position: 'relative', overflow: 'hidden', flexShrink: 0,
        cursor: 'default',
      }}
    >
      {initials}
      {avatar && (
        <img
          src={avatar}
          alt=""
          onError={(e) => { e.target.style.display = 'none'; }}
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: 'cover', borderRadius: '50%',
          }}
        />
      )}
    </div>
  );
}

export default function PresenceBar() {
  const self = useSelf();
  const others = useOthers();
  const MAX = 5;

  return (
    <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 6 }}>
      {self && (
        <Avatar name={self.info?.name || 'You'} avatar={self.info?.avatar} isYou />
      )}
      {others.slice(0, MAX).map((other) => (
        <Avatar
          key={other.connectionId}
          name={other.info?.name || 'Someone'}
          avatar={other.info?.avatar}
          isYou={false}
        />
      ))}
      {others.length > MAX && (
        <div style={{
          width: 28, height: 28, borderRadius: '50%',
          background: 'rgba(255,255,255,0.08)', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          fontSize: 10, color: '#666', marginLeft: -6,
        }}>
          +{others.length - MAX}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Add PresenceBar to Viewer.jsx top bar**

Add import at the top of `src/components/Viewer.jsx`:
```jsx
import PresenceBar from './PresenceBar';
```

Replace the top bar `<div>` content in Viewer.jsx:
```jsx
<div style={{
  height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  padding: '0 16px', flexShrink: 0,
}}>
  <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
  <PresenceBar />
  {!isPresenter && (
    <button
      onClick={takeControl}
      style={{
        padding: '6px 14px', background: '#AB8CFF', color: '#fff',
        border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13,
      }}
    >
      Take control
    </button>
  )}
</div>
```

- [ ] **Step 3: Verify presence**

Open two tabs → both avatars appear in the top bar of both tabs in real time.

- [ ] **Step 4: Commit**

```bash
git add src/components/PresenceBar.jsx src/components/Viewer.jsx
git commit -m "feat: add live presence bar with avatars"
```

---

### Task 10: Cursor overlay

**Files:**
- Create: `src/components/CursorOverlay.jsx`
- Modify: `src/components/Viewer.jsx`

- [ ] **Step 1: Create src/components/CursorOverlay.jsx**

```jsx
import { useOthers } from '../liveblocks.config';

const COLORS = ['#AB8CFF', '#F26845', '#D9F449', '#FF8ECA', '#5AC8F5'];

export default function CursorOverlay() {
  const others = useOthers();

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {others.map((other) => {
        const cursor = other.presence?.cursor;
        if (!cursor) return null;
        const name = other.info?.name || 'Someone';
        const color = COLORS[name.charCodeAt(0) % COLORS.length];

        return (
          <div
            key={other.connectionId}
            style={{
              position: 'absolute',
              left: `${cursor.x * 100}%`,
              top: `${cursor.y * 100}%`,
              transform: 'translate(-2px, -2px)',
              pointerEvents: 'none',
            }}
          >
            <div style={{
              width: 10, height: 10, borderRadius: '50%',
              background: color, border: '2px solid #fff',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.4)',
            }} />
            <div style={{
              marginTop: 4, marginLeft: 6, background: color, color: '#fff',
              fontSize: 11, padding: '2px 6px', borderRadius: 4,
              whiteSpace: 'nowrap', fontWeight: 500,
            }}>
              {name.split(' ')[0]}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Add cursor tracking + CursorOverlay to Viewer.jsx**

Add imports at the top of `src/components/Viewer.jsx`:
```jsx
import CursorOverlay from './CursorOverlay';
```

Also add `useUpdateMyPresence` to the import from `'../liveblocks.config'`.

Add inside the Viewer component (after existing hooks):
```jsx
const updateMyPresence = useUpdateMyPresence();

const handleMouseMove = useCallback((e) => {
  const rect = e.currentTarget.getBoundingClientRect();
  updateMyPresence({
    cursor: {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    },
  });
}, [updateMyPresence]);

const handleMouseLeave = useCallback(() => {
  updateMyPresence({ cursor: null });
}, [updateMyPresence]);
```

Update the iframe container `<div>` (the `<div style={{ flex: 1, position: 'relative' }}>`) to:
```jsx
<div
  onMouseMove={handleMouseMove}
  onMouseLeave={handleMouseLeave}
  style={{ flex: 1, position: 'relative' }}
>
  <SlideFrame
    ref={frameRef}
    slug={slug}
    onSlideChange={handleSlideChange}
    onDeckInfo={setSlideCount}
  />
  <CursorOverlay />
</div>
```

- [ ] **Step 3: Verify cursors**

Open two browser windows side by side at the same URL. Move mouse over the slide area in one window → a colored dot + first name appears in the other window in real time.

- [ ] **Step 4: Commit**

```bash
git add src/components/CursorOverlay.jsx src/components/Viewer.jsx
git commit -m "feat: add real-time cursor overlay via liveblocks presence"
```

---

### Task 11: Drawing canvas

**Files:**
- Create: `src/components/DrawingCanvas.jsx`
- Modify: `src/components/Viewer.jsx`

- [ ] **Step 1: Create src/components/DrawingCanvas.jsx**

```jsx
import { useRef, useEffect, useCallback, useState } from 'react';
import { useStorage, useMutation } from '../liveblocks.config';

export default function DrawingCanvas({ activeSlide, isPresenter }) {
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
    if (!drawMode || !isPresenter) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];
  }, [drawMode, isPresenter]);

  const draw = useCallback((e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const point = getPoint(e);
    const pts = currentPointsRef.current;
    currentPointsRef.current.push(point);

    // Preview locally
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
          pointerEvents: drawMode && isPresenter ? 'auto' : 'none',
          cursor: drawMode && isPresenter ? 'crosshair' : 'default',
        }}
      />
      {isPresenter && (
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

- [ ] **Step 2: Add DrawingCanvas to Viewer.jsx**

Add import at top of `src/components/Viewer.jsx`:
```jsx
import DrawingCanvas from './DrawingCanvas';
```

Inside the iframe container div (after `<CursorOverlay />`):
```jsx
<DrawingCanvas activeSlide={currentSlide ?? 0} isPresenter={isPresenter} />
```

- [ ] **Step 3: Verify drawing**

1. Open two tabs
2. In Tab 1 (presenter), click "✏️ Draw" → draw on the slide
3. Tab 2 should show the strokes appearing in real time
4. Click "Clear" → strokes disappear for both tabs
5. Navigate to a different slide → strokes from previous slide don't show (per-slide)

- [ ] **Step 4: Commit**

```bash
git add src/components/DrawingCanvas.jsx src/components/Viewer.jsx
git commit -m "feat: add collaborative drawing canvas via liveblocks livelist"
```

---

### Task 12: Deck list home page

**Files:**
- Modify: `src/components/DeckList.jsx`

- [ ] **Step 1: Update src/components/DeckList.jsx**

```jsx
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function DeckList({ user }) {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/decks/manifest.json')
      .then((r) => r.json())
      .then((data) => { setDecks(data.decks || []); setLoading(false); })
      .catch(() => { setDecks([]); setLoading(false); });
  }, []);

  const handleSignOut = () => supabase.auth.signOut();

  return (
    <div style={{ minHeight: '100vh', background: '#111', padding: 40 }}>
      {/* Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 48,
      }}>
        <img src="/logo.png" alt="Hily" style={{ height: 32 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: '#555', fontSize: 14 }}>{user.email}</span>
          <button
            onClick={handleSignOut}
            style={{
              padding: '6px 14px', background: 'transparent', color: '#555',
              border: '1px solid #2a2a2a', borderRadius: 6, cursor: 'pointer', fontSize: 13,
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <p style={{ color: '#444' }}>Loading…</p>
      ) : decks.length === 0 ? (
        <p style={{ color: '#444' }}>No decks in manifest.json</p>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 16,
        }}>
          {decks.map((deck) => (
            <div
              key={deck.slug}
              onClick={() => navigate(`/viewer/${deck.slug}`)}
              style={{
                background: '#1a1a1a', borderRadius: 10, padding: 20,
                cursor: 'pointer', border: '1px solid #2a2a2a',
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#3a3a3a'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#2a2a2a'; }}
            >
              <div style={{ fontSize: 11, color: '#555', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {deck.date}
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, color: '#fff', marginBottom: 4 }}>
                {deck.title}
              </div>
              {deck.tagline && (
                <div style={{ fontSize: 13, color: '#666' }}>{deck.tagline}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev
```

`http://localhost:5173/` shows deck list. Clicking a card navigates to `/viewer/{slug}`.

- [ ] **Step 3: Commit**

```bash
git add src/components/DeckList.jsx
git commit -m "feat: add deck list home page from manifest.json"
```

---

### Task 13: Build + deploy to Vercel

- [ ] **Step 1: Test production build**

```bash
npm run build
npm run preview
```

Open `http://localhost:4173` and verify:
- Sign in works
- Deck list shows
- `/viewer/product-demo-q2-2026` opens the deck
- `/decks/product-demo-q2-2026.html` opens the raw deck (static file)

- [ ] **Step 2: Add env vars to Vercel**

```bash
vercel env add VITE_LIVEBLOCKS_PUBLIC_KEY production
```
Enter: your `pk_dev_...` key

```bash
vercel env add VITE_SUPABASE_URL production
```
Enter: `https://pppfjhtsbhzdarcrlymt.supabase.co`

```bash
vercel env add VITE_SUPABASE_ANON_KEY production
```
Enter: `sb_publishable_zrAjj6hJqV2taurE3FSK-w_Zj57i2wk`

- [ ] **Step 3: Deploy**

```bash
vercel --prod --yes
```

Expected: `Production: https://hily-presentation.vercel.app [Ns]`

- [ ] **Step 4: Verify production**

1. Open `https://hily-presentation.vercel.app` → sign in
2. Deck list loads
3. Open a deck in two different browser windows
4. Navigate in one → the other follows within 100ms
5. Move mouse → cursor appears in the other window
6. Click "✏️ Draw" → draw → appears in other window

- [ ] **Step 5: Final commit**

```bash
git add .
git commit -m "feat: complete liveblocks + react migration — stable real-time sync"
```

---

## Success Criteria

- [ ] Navigating slides syncs in < 100ms across all clients
- [ ] New user joining an active room immediately sees the current slide (no refresh needed)
- [ ] Network disconnect → reconnect restores sync automatically
- [ ] Cursor positions update in real time for all participants
- [ ] Drawing strokes appear live for all participants; clear removes for all
- [ ] Only the presenter (presenterId) can change slides; others can take control
