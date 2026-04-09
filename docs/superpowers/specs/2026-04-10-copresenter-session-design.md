# Co-Presenter Session Design
**Date:** 2026-04-10
**Status:** Approved

## Problem

Поточна система має одного presenter (`presenterId` в Liveblocks Storage). Інші користувачі можуть лише "взяти контроль" (замінити presenter). Немає концепції co-presenter, немає join flow, немає автоматичної передачі ролі при дисконнекті.

## Solution

Додати `joined: LiveMap<userId, timestamp>` в Liveblocks Storage. Будь-який copresenter/admin може приєднатись до активної сесії. Всі joined учасники мають повні рівні права. При дисконнекті presenter — найраніше приєднаний co-presenter автоматично стає presenter.

## Підхід

**A — Роль у Liveblocks JWT + `LiveMap` в Storage** (обраний)

- Edge function `liveblocks-auth` читає `role` з `presentation_users` і вкладає в `userInfo.role`
- `joined` зберігається в Liveblocks Storage — персистентний, переживає reconnect
- Auto-promote через детермінований sort за joinTimestamp — без race conditions
- Роль доступна через `useSelf()?.info?.role` без додаткових Supabase запитів на клієнті

## Data Model

### Liveblocks Storage

```ts
type Storage = {
  currentSlide: number;
  presenterId: string | null;          // null = сесія не активна
  joined: LiveMap<string, number>;     // userId → joinTimestamp (ms)
  strokes: LiveList<Stroke>;
};
```

### UserMeta (Liveblocks userInfo)

```ts
type UserMeta = {
  id: string;
  info: {
    name: string;
    avatar: string;
    role: string;  // 'admin' | 'copresenter' | 'viewer'
  };
};
```

### Похідні стани на клієнті

```ts
const isPresenter   = self?.id === presenterId;
const isJoined      = joined?.has(self?.id ?? '');
const isParticipant = isPresenter || isJoined;
const canJoin       = ['admin', 'copresenter'].includes(self?.info?.role ?? '');
const sessionActive = !!presenterId;
```

## Session State Machine

| Стан | Умова | UI |
|------|-------|-----|
| No session | `!sessionActive` | Copresenter/admin: "Start presentation" · Viewer: нічого |
| Presenting | `isPresenter` | Badge "Presenting" + "End" |
| Co-presenter | `isJoined && !isPresenter` | Badge "Co-presenter" + "Leave" |
| Can join | `sessionActive && canJoin && !isParticipant` | "Join [Name]'s session" |
| Viewer | `sessionActive && !canJoin && !isParticipant` | Слідує за слайдами, без UI |
| Presenter offline | `sessionActive && !presenterOnline` | Auto-promote (без UI дії) |

## Actions

```ts
// Start: тільки copresenter/admin
startPresentation: storage.set('presenterId', self.id); joined.clear();

// Join: тільки copresenter/admin
joinSession: joined.set(self.id, Date.now());

// Leave: co-presenter залишає сесію
leaveSession: joined.delete(self.id);

// End: тільки presenter
endPresentation: storage.set('presenterId', null); joined.clear();

// Auto-promote: виконує тільки promoted user
promote: storage.set('presenterId', self.id); joined.delete(self.id);
```

## Права учасників

| Дія | Presenter | Co-presenter | Viewer |
|-----|-----------|--------------|--------|
| Перемикати слайди | ✓ | ✓ | — |
| Малювати | ✓ | ✓ | — |
| Reorder slides | ✓ | ✓ | — |
| Курсор видимий | ✓ | ✓ | ✓ |
| Закінчити сесію | ✓ | — | — |

Viewers завжди слідують за `currentSlide` з Storage — локальна навігація не синхронізується.

## Auto-Promote Logic

При дисконнекті presenter детермінований алгоритм без race condition:

```ts
useEffect(() => {
  if (!presenterId || !sessionActive) return;

  const presenterOnline =
    self?.id === presenterId ||
    others.some(o => o.id === presenterId);

  if (presenterOnline || !isJoined) return;

  // Всі co-presenters незалежно обчислюють одного переможця
  const entries = [...(joined?.entries() ?? [])]
    .sort(([, a], [, b]) => a - b); // ascending by joinTimestamp

  const nextPresenterId = entries[0]?.[0];

  // Тільки переможець пише в Storage
  if (nextPresenterId === self?.id) {
    promote();
  }
}, [presenterId, others, joined, self, isJoined]);
```

**Чому безпечно:**
- Детермінований sort → всі clients обчислюють однакового переможця
- Тільки один client (переможець) запускає mutation
- Якщо presenter повертається до promote — `presenterOnline = true`, mutation не запускається
- Liveblocks CRDT консистентний навіть при одночасних writes

## Файли

| Файл | Зміна |
|------|-------|
| `supabase/functions/liveblocks-auth/index.ts` | Читає `role` з `presentation_users`, вкладає в `userInfo` |
| `src/liveblocks.config.ts` | `LiveMap` в imports/Storage type, `role` в UserMeta |
| `src/components/ViewerPage.jsx` | `joined: new LiveMap({})` в `initialStorage` |
| `src/components/Viewer.jsx` | Стани, mutations, auto-promote, навігація через `isParticipant` |
| `src/components/DrawingCanvas.jsx` | `isPresenter` prop → `isParticipant` |

**Без змін:** `SlideFrame.jsx`, `Thumbnails.jsx`, `PresenceBar.jsx`, Supabase schema.

## Stability Заходи

- `joined` в Storage (не presence) — зберігається при reconnect
- Liveblocks автоматично reconnects та відновлює Storage sync
- Auto-promote спрацьовує тільки після стандартного Liveblocks presence timeout (~5s)
- `joined.clear()` при `startPresentation` — завжди чистий старт нової сесії
- Детермінований promote алгоритм — консистентний без distributed locks

## Success Criteria

- Copresenter/admin бачить "Join" кнопку коли сесія активна
- Після join: навігація слайдів з обох сторін синхронізується < 100ms
- Малювання та курсори видимі всім учасникам
- При дисконнекті presenter: перший co-presenter автоматично отримує роль без ручних дій
- Reconnect не вимагає повторного join
- Viewers завжди слідують за presenter, не можуть впливати на стан
