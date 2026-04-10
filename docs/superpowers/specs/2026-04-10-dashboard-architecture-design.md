# Dashboard & Multi-Tenant Architecture Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Перетворити поточний single-tenant internal tool на SaaS-платформу з multi-tenant архітектурою, self-service онбордингом, per-project auth налаштуваннями та freemium монетизацією.

**Architecture:** Підхід B — Landing + App split. `/` — публічний лендинг, `/app/*` — весь продукт. Ієрархія: Organization → Projects → Decks/Templates. Ролі на рівні проекту. Supabase Auth розширюється до email/password + magic link поруч з Google OAuth.

**Tech Stack:** React 18 + React Router v6 + Vite + Supabase (Auth + PostgreSQL + RLS) + Liveblocks (viewer)

---

## 1. Routing & Navigation

### Публічна зона (unauthenticated)

| Route | Компонент | Призначення |
|---|---|---|
| `/` | `LandingPage` | Маркетинговий лендинг (stub зараз — одна кнопка → /login) |
| `/login` | `AuthPage` | Sign in / Sign up / Forgot password |
| `/invite/:token` | `InvitePage` | Прийняти запрошення в організацію/проект |
| `/p/:slug` | `ViewerPage` | Перегляд декку (раніше `/viewer/:slug`) |

### Продукт (authenticated, `/app/*`)

| Route | Компонент | Призначення |
|---|---|---|
| `/app` | redirect | → перший org або `/app/new` |
| `/app/new` | `OnboardingPage` | Створити організацію + перший проект |
| `/app/:orgSlug` | `OrgDashboard` | Сітка проектів організації |
| `/app/:orgSlug/members` | `OrgMembers` | Управління членами (замінює admin.html) |
| `/app/:orgSlug/settings` | `OrgSettings` | Назва, лого, план, білінг |
| `/app/:orgSlug/:projectSlug` | `ProjectView` | Декки + Шаблони |
| `/app/:orgSlug/:projectSlug/settings` | `ProjectSettings` | Auth options, domain restriction |

### Layout-ієрархія

```
AppShell (навбар: org switcher + аватар + logout)
└── OrgLayout (сайдбар: список проектів + Members + Settings)
    └── ProjectLayout (таби: Decks / Templates / Members / Settings)
```

### Що змінюється від поточного
- `/viewer/:slug` → `/p/:slug` (redirect зі старого URL для зворотної сумісності)
- `admin.html` → `/app/:orgSlug/members` (React, не окремий HTML файл)
- `/` стає лендингом; поточний DeckList переїжджає в `/app/:orgSlug/:projectSlug`

---

## 2. Data Model

### Нові таблиці

```sql
-- Організація (компанія-клієнт)
organizations (
  id          uuid PK,
  slug        text UNIQUE NOT NULL,
  name        text NOT NULL,
  logo_url    text,
  plan        text NOT NULL DEFAULT 'free',  -- free | pro | enterprise
  plan_limits jsonb NOT NULL DEFAULT '{
    "max_projects": 1,
    "max_members": 5,
    "max_decks": 10
  }',
  owner_id    uuid → users,
  created_at  timestamptz
)

-- Проект всередині організації
projects (
  id           uuid PK,
  slug         text NOT NULL,
  org_id       uuid → organizations,
  name         text NOT NULL,
  description  text,
  created_by   uuid → users,
  created_at   timestamptz,
  UNIQUE(org_id, slug)
)

-- Членство в організації
org_members (
  org_id     uuid → organizations,
  user_id    uuid → users,
  role       text NOT NULL,  -- owner | admin | member
  joined_at  timestamptz,
  PRIMARY KEY (org_id, user_id)
)

-- Членство в проекті з роллю
project_members (
  project_id   uuid → projects,
  user_id      uuid → users,
  role         text NOT NULL,  -- viewer | copresenter | admin
  invited_by   uuid → users,
  joined_at    timestamptz,
  PRIMARY KEY (project_id, user_id)
)

-- Auth налаштування проекту
project_auth_settings (
  project_id                uuid PK → projects,
  allow_google              bool NOT NULL DEFAULT true,
  allow_email               bool NOT NULL DEFAULT false,
  domain_restriction        text[],  -- ['appflame.com'] або NULL = без обмежень
  require_email_confirmation bool NOT NULL DEFAULT true
)

-- Запрошення
invitations (
  id          uuid PK,
  token       text UNIQUE NOT NULL,
  email       text NOT NULL,
  org_id      uuid → organizations,
  project_id  uuid → projects,  -- nullable = запрошення в org без проекту
  role        text NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_by  uuid → users,
  accepted_at timestamptz  -- NULL = ще не прийнято
)
```

### Зміни в існуючих таблицях

```sql
-- decks отримує project_id
ALTER TABLE decks ADD COLUMN project_id uuid REFERENCES projects(id);

-- presentation_users залишається без перейменування — це user-профіль,
-- id відповідає auth.users.id. Нові таблиці (org_members, project_members)
-- посилаються на presentation_users.id як на "users".
```

### Міграція поточних даних
1. Створити org `appflame` + project `hily`
2. Перенести `presentation_users` → `org_members` (role: admin/member) + `project_members`
3. `UPDATE decks SET project_id = <hily_project_id>`

### Freemium ліміти
Зберігаються в `organizations.plan_limits` (JSONB). Зміна плану = один UPDATE рядка. Перевіряються на рівні Edge Function або server-side перед створенням ресурсів (не в RLS).

Орієнтовні плани:

| Plan | Projects | Members | Decks |
|---|---|---|---|
| Free | 1 | 5 | 10 |
| Pro | 10 | 50 | 100 |
| Enterprise | unlimited | unlimited | unlimited |

---

## 3. Auth Architecture

### Провайдери (Supabase Auth — глобальний)

| Провайдер | Статус |
|---|---|
| Google OAuth | є, прибрати хардкод `@appflame.com` |
| Email + Password | додати |
| Magic Link (email) | додати |

Supabase Auth єдиний auth-шар. Після входу — перевірка `org_members`.

### Per-project Auth Settings (`project_auth_settings`)

Налаштування **не блокують логін** — вони контролюють:
- Які методи доступні при прийнятті запрошення
- Хто може бути запрошений (domain restriction перевіряється при invite)

### Login Flow

```
/login
  → Google / Email+Password / Magic Link
  → Supabase session
  → є org_members запис? → /app/:orgSlug
  → немає?              → /app/new (onboarding)
```

### Invitation Flow

```
Email з /invite/:token
  → не залогінений → /login?next=/invite/:token
  → залогінений    → validate token (not expired, email matches)
  → domain check   → додати в project_members + org_members
  → /app/:orgSlug/:projectSlug
```

### Onboarding Flow (self-service)

```
Реєстрація → /app/new
  Step 1: Назва організації → автогенерація slug
  Step 2: Назва першого проекту
  → CREATE organization + project + org_members(owner) + project_members(admin)
  → /app/:orgSlug/:projectSlug
```

---

## 4. Screens

### `/` — Landing
Stub: логотип + tagline + кнопка "Get started" → `/login`. Пізніше: features, pricing, testimonials (можлива заміна на Next.js без торкання `/app`).

### `/login` — Auth Page
- Два стани в одному компоненті: Sign in / Sign up
- Провайдери відповідно до глобальних налаштувань
- Forgot password flow (Supabase reset email)

### `/app/new` — Onboarding
Мінімальний wizard (2 кроки):
1. Org name → slug preview
2. First project name
Кнопка "Create workspace" → redirect в новий проект.

### `/app/:orgSlug` — Org Dashboard
- Сітка проектів: картка = назва + к-сть декків + к-сть членів + дата оновлення
- "+ New project" (перевірка ліміту плану)
- Header: org switcher (якщо user в кількох org), аватар, settings

### `/app/:orgSlug/:projectSlug` — Project View
**Tab: Decks** — поточний DeckList. Картки декків, фільтри, "+ New deck".
**Tab: Templates** — шаблони проекту (заготовки для нових декків).

Лівий сайдбар: список всіх проектів орги (швидке переключення без виходу з org-контексту).

### `/app/:orgSlug/members` — Org Members (замінює admin.html)
- Таблиця: аватар, ім'я, email, org role, проекти (список бейджів), last seen
- Фільтр по ролі, пошук по email/імені
- "Invite" → модалка: email + org role + опціонально одразу project
- Зміна ролі inline (dropdown)
- Видалення з орги

### `/app/:orgSlug/:projectSlug/settings` — Project Settings
**Auth:**
- Toggle: Allow Google OAuth
- Toggle: Allow Email login
- Domain restriction: поле `@domain.com` (можна кілька)
- Toggle: Require email confirmation

**Danger zone:** Rename project, Delete project

### `/app/:orgSlug/settings` — Org Settings
- General: назва, slug, лого
- Plan: поточний план + ліміти (прогрес-бари: X/10 decks), кнопка "Upgrade"
- Billing: майбутнє (Stripe integration)
- Danger zone: Delete organization

---

## 5. Access Control

### Org-level ролі

| Роль | Права |
|---|---|
| `owner` | Все + білінг + delete org |
| `admin` | Manage members, projects, settings (крім білінгу) |
| `member` | Бачить org, доступ тільки до проектів де є project_member |

### Project-level ролі

| Роль | Права |
|---|---|
| `admin` | Manage project members, settings, decks |
| `copresenter` | Create/edit decks, run presentations |
| `viewer` | View decks, join live sessions (read-only) |

**Правило:** Org `owner`/`admin` автоматично мають project `admin` доступ до всіх проектів орги — без запису в `project_members`. Реалізується через RLS helper function `is_org_admin(org_id)` що перевіряє `org_members.role IN ('owner', 'admin')`.

### RLS Policies (ключові)

```sql
-- decks: читати може будь-який member орги з доступом до проекту
-- змінювати може copresenter/admin в project_members (або org admin)

-- projects: читати може org member
-- змінювати може org admin або project admin

-- project_members: читати може org member
-- змінювати може project admin або org admin

-- organizations: читати може org member
-- змінювати може org owner/admin
```

### Freemium обмеження (Edge Function / server-side)
```
Before CREATE project → count(projects WHERE org_id) vs plan_limits.max_projects
Before INVITE user    → count(org_members WHERE org_id) vs plan_limits.max_members
Before CREATE deck    → count(decks WHERE project_id) vs plan_limits.max_decks
```

---

## 6. Монетизація (foundation)

Архітектура закладає hooks для монетизації але не реалізує білінг:

- `organizations.plan` + `organizations.plan_limits` — все що потрібно для freemium
- Ліміти перевіряються server-side → легко додати Stripe Webhooks для апґрейду
- `invitations` таблиця дозволяє відстежувати viral growth (хто кого запрошує)
- Майбутнє: `organization_subscriptions` таблиця для Stripe subscription state

**Upgrade flow (майбутнє):**
Кнопка "Upgrade" в Org Settings → Stripe Checkout → Webhook → UPDATE organizations SET plan, plan_limits.

---

## Implementation Phases

Цей дизайн реалізується в кількох фазах:

**Phase 1 — Foundation (data model + routing)**
- Supabase міграції: organizations, projects, project_members, org_members, invitations, project_auth_settings
- Оновити decks з project_id
- React Router: нова структура routes + layout components
- Перенести DeckList в Project View
- Landing stub + Login page (Google OAuth без @appflame.com хардкоду)

**Phase 2 — Org & Project management**
- Onboarding flow (create org + project)
- Org Dashboard (project grid)
- Project View (decks + templates tabs)
- Org Members (перенести admin.html в React)
- Invite flow

**Phase 3 — Project Settings & Auth options**
- project_auth_settings UI
- Email/password + Magic link auth providers
- Domain restriction enforcement
- Org Settings (plan display, limits UI)

**Phase 4 — Monetization hooks**
- Freemium limit enforcement
- Upgrade button + Stripe Checkout (коли буде потреба)
