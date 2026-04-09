# Liveblocks + React Migration Design
**Date:** 2026-04-09  
**Status:** Approved

## Problem

Поточна синхронізація слайдів на vanilla JS + Supabase broadcasts нестабільна:
- Broadcasts fire-and-forget — dropped messages = desync
- ~400 рядків складної fallback логіки (broadcast + DB polling + presence)
- Race conditions між трьома шарами синку
- iframe postMessage додає додатковий шар ненадійності
- Join button не з'являється без перезавантаження сторінки

## Solution

Замінити весь sync-код на Liveblocks — сервіс побудований для real-time collaboration. Додати React + Vite як фреймворк. Supabase залишається для auth і зберігання деків.

## Architecture

```
React App (Vite)
├── useStorage()      → currentSlide, presenterId, strokes (CRDT, надійний)
├── useOthers()       → cursors, presence (per-user, real-time)
└── useBroadcastEvent → confetti та UI ефекти (ephemeral)

Supabase (незмінно)
├── Auth (Google OAuth)
├── decks, slides tables
└── Edge Function: liveblocks-auth (видає Liveblocks токени)

Liveblocks
└── Room: deck-{slug} (одна кімната = одна сесія)
```

## Data Model

### Liveblocks Storage (CRDT — персистентний)
```ts
type Storage = {
  currentSlide: number;      // поточний слайд презентера
  presenterId: string;       // userId власника контролю
  strokes: LiveList<Stroke>; // малювання (зберігається між сесіями)
};

type Stroke = {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  slideIndex: number;
};
```

### Liveblocks Presence (per-user, ефемерний)
```ts
type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: 'presenter' | 'viewer';
};
```

### Liveblocks Broadcast (fire-and-forget, UI ефекти)
```ts
type BroadcastEvent =
  | { type: 'CONFETTI'; seed: number }
  | { type: 'EFFECT'; name: string };
```

## Навігація слайдів

```js
// Презентер переходить:
const { currentSlide } = useMutation(({ storage }, index) => {
  storage.set('currentSlide', index);
}, []);

// Всі глядачі — автоматично через React:
const currentSlide = useStorage(root => root.currentSlide);
// iframe отримує goTo через postMessage коли currentSlide змінюється
```

**Проблеми які зникають автоматично:**
- Race conditions → CRDT вирішує конфлікти
- Late-joiner → читає поточний Storage при підключенні
- Reconnect → Liveblocks відновлює підключення автоматично
- Polling → не потрібен

## Cursor Sharing

```js
// Презентер:
useEffect(() => {
  const handler = (e) => updateMyPresence({ cursor: normalize(e) });
  window.addEventListener('mousemove', handler);
  return () => window.removeEventListener('mousemove', handler);
}, []);

// Глядачі:
const others = useOthers();
// Рендеримо CursorOverlay з others[i].presence.cursor
```

## Drawing

Liveblocks `LiveList<Stroke>` + canvas overlay поверх iframe. Нові штрихи додаються в Storage → всі бачать в реальному часі. Очищення — `storage.get('strokes').clear()`.

## Auth Flow

```
1. Користувач → Supabase Google OAuth (без змін)
2. React отримує Supabase session
3. LiveblocksProvider робить POST до /functions/v1/liveblocks-auth
   з Supabase JWT
4. Edge Function перевіряє токен → видає Liveblocks токен
5. Liveblocks підключається до Room deck-{slug}
```

### Edge Function (liveblocks-auth)
```ts
import { Liveblocks } from '@liveblocks/node';
const liveblocks = new Liveblocks({ secret: Deno.env.get('LIVEBLOCKS_SECRET') });

Deno.serve(async (req) => {
  const { room } = await req.json();
  const user = await getUserFromSupabaseJWT(req);
  
  const { body } = await liveblocks.identifyUser(
    { userId: user.id },
    { userInfo: { name: user.name, avatar: user.avatar } }
  );
  return new Response(body);
});
```

**Env secrets:**
- `LIVEBLOCKS_SECRET` → Supabase Edge Function env
- `VITE_LIVEBLOCKS_PUBLIC_KEY` → клієнт (публічний)

## Project Structure

```
hily-presentation/
├── src/
│   ├── main.jsx
│   ├── App.jsx                  // auth + routing
│   ├── liveblocks.config.ts     // типи Storage/Presence
│   ├── components/
│   │   ├── Viewer.jsx           // замінює viewer.html
│   │   ├── SlideFrame.jsx       // iframe + postMessage
│   │   ├── Thumbnails.jsx       // бокова панель
│   │   ├── PresenceBar.jsx      // аватари учасників
│   │   ├── CursorOverlay.jsx    // курсори інших
│   │   └── DrawingCanvas.jsx    // малювання
│   └── lib/
│       └── supabase.js          // без змін
├── public/
│   ├── decks/                   // HTML деки — БЕЗ ЗМІН
│   └── fonts/                   // без змін
├── supabase/functions/
│   └── liveblocks-auth/
│       └── index.ts
├── index.html
├── vite.config.js
└── vercel.json
```

## Migration Strategy

**Фаза 1 — Setup (1 день)**
- Додати Vite + React
- Налаштувати LiveblocksProvider з Supabase auth
- Задеплоїти Edge Function liveblocks-auth
- Перевірити що Room створюється і токени видаються

**Фаза 2 — Viewer (2-3 дні)**
- Переписати viewer.html → Viewer.jsx
- Реалізувати навігацію через useStorage
- Додати CursorOverlay
- Видалити весь старий sync-код (~400 рядків)

**Фаза 3 — Drawing (1-2 дні)**
- DrawingCanvas з LiveList<Stroke>
- Presenter control (передача presenterId)

**Фаза 4 — Index (1 день)**
- index.html → App.jsx (список деків)

## What Gets Deleted

- Весь sync код у viewer.html: `_writeSlideState`, `_remoteFollow`, `_broadcastSlideIfInSession`, `_startHeartbeat`, `_startSyncPoll`, `_fetchAndFollowCurrentSlide`
- `live_slide_state` таблиця (більше не потрібна)
- `viewer_positions` таблиця
- `initRealtime` функція (~200 рядків)
- `initDbChanges` для sync (reorder частина залишається)

## Cost

Liveblocks free tier: 100 monthly active users, 200k monthly API calls.  
Для внутрішньої команди 5-20 людей — достатньо на роки.

## Success Criteria

- Навігація слайдів синхронізується < 100ms
- Late-joiner одразу бачить поточний слайд без refresh
- Reconnect після втрати мережі відновлюється автоматично
- Cursor показується у всіх учасників в реальному часі
- Малювання видно всім одночасно
