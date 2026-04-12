# Screen Architecture Implementation Plan
**Date:** 2026-04-12  
**Goal:** Привести app-screens у відповідність до Figma-архітектури (landing → org → projects → project з templates + decks). Viewer не чіпаємо.

---

## Поточний стан vs Figma

| Екран | Figma | Зараз | Дельта |
|---|---|---|---|
| Landing | Gray + "Sign in" | `LandingPage` | ✓ є |
| Org picker | Список org-карток | `AppRedirect` → одразу до орг | потрібен тільки при multi-org |
| Projects (org) | Sidebar + project cards + deck count | `OrgDashboard` + `OrgLayout` | незначні правки |
| Project | Header + 2 CTAs + Templates + Decks | `ProjectView` → `DeckList` | **великий рефактор** |

---

## Phase 1 — DB: таблиця templates

**Файл:** `supabase/migrations/010_templates.sql`

```sql
create table templates (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  name        text not null,
  slug        text not null,
  accent      text not null default 'coral',
  created_by  uuid references auth.users(id),
  created_at  timestamptz default now()
);

alter table templates enable row level security;

-- Члени проекту можуть читати
create policy "project members read templates"
  on templates for select
  using (
    exists (
      select 1 from project_members
      where project_id = templates.project_id
        and user_id = auth.uid()
    )
  );

-- Члени проекту можуть створювати
create policy "project members insert templates"
  on templates for insert
  with check (
    exists (
      select 1 from project_members
      where project_id = templates.project_id
        and user_id = auth.uid()
    )
  );

-- Тільки admin/editor можуть видаляти
create policy "project admins delete templates"
  on templates for delete
  using (
    exists (
      select 1 from project_members
      where project_id = templates.project_id
        and user_id = auth.uid()
        and role in ('admin', 'editor')
    )
  );
```

---

## Phase 2 — ProjectView: розбити на Templates + Decks

**Зміни:**
- `src/pages/ProjectView.jsx` — замінити `<DeckList>` на новий `<ProjectContent>`
- `src/components/ProjectContent.jsx` — **новий файл**
- `src/components/DeckList.jsx` — відокремити `BentoGrid` і логіку від хедера; або залишити як є і використовувати всередині ProjectContent

### Структура ProjectContent

```
ProjectContent
├── Header (назва проекту + 2 кнопки: Generate template, Generate deck)
├── TemplatesSection
│   ├── Section header "Templates"
│   └── TemplateCard[] (або EmptyTemplates)
└── DecksSection
    ├── Section header "Decks"
    └── DeckGrid (існуючий BentoGrid з DeckList)
```

**Props:** `{ projectId, projectName, orgSlug, projectSlug }`

**Запити:**
- Templates: `supabase.from('templates').select('*').eq('project_id', projectId)`
- Decks: існуюча логіка з `DeckList` (manifest + supabase decks)

### TemplateCard

```
┌──────────────────────────┐
│  [accent dot]  [name]    │
│                          │
│  Created: Feb 13         │
└──────────────────────────┘
```
При кліку → `/app/:orgSlug/:projectSlug/template/:templateSlug`
(viewer для template — окремий крок, поки просто заглушка)

---

## Phase 3 — Generate Template page

**Файл:** `src/pages/CreateTemplatePage.jsx`  
**Route:** `/app/:orgSlug/:projectSlug/create-template`

Аналог `CreateDeckPage`:
- Поле для назви шаблону
- Accent picker
- Кнопка "Generate template" (задизейблена з banner "Edge Function not deployed")
- Fallback: просто вставити назву → зберегти шаблон без AI (ручний режим)

**Без AI поки:** Edge Function для шаблонів — окрема задача після підключення API key. На першому кроці "Create template" = просто зберегти запис у БД.

---

## Phase 4 — Deck cards: thumbnail preview

**Файл:** `src/components/DeckList.jsx` → `DeckCard`

Figma показує великий preview-блок зверху картки. Для статичних дек — `/decks/:slug/thumb.png` або `/decks/:slug.html` (iframe preview). Для AI — blank або gradient placeholder.

**Рішення:** додати `<div style={{ aspectRatio: '16/9', background: gradient, ... }} />` зверху картки. Справжні thumbnails — окрема задача (потребує генерації thumb.png при білді).

На першому кроці: **кольоровий placeholder** (accent gradient) замість реального скріншоту.

---

## Phase 5 — Billing page (placeholder)

**Файл:** `src/pages/BillingPage.jsx`  
**Route:** `/app/:orgSlug/billing`

Просто сторінка-заглушка: поточний план, usage stats (з `org.plan_limits`), кнопка "Upgrade" (не активна). Щоб sidebar-лінк не вів у 404.

**OrgLayout sidebar:** додати "Billing" між Members і Settings.

---

## Phase 6 — OrgDashboard: minor cleanup

**Файл:** `src/pages/OrgDashboard.jsx`

- Заголовок "Your workspace" → "Projects" (відповідно до Figma)
- Project card: додати deck count (потрібен додатковий join або окремий запит)

**DB query для deck count:**
```sql
select projects.*, count(decks.id) as deck_count
from projects
left join decks on decks.project_id = projects.id
where projects.org_id = $1
group by projects.id
```

---

## Phase 7 — OrgLayout sidebar rename

**Файл:** `src/layouts/OrgLayout.jsx`

- "Members" → "Team" (відповідно до Figma)
- Додати "Billing" item → `/app/:orgSlug/billing`
- "Settings" → залишити як є (або "Organization settings")

---

## Порядок виконання

```
Phase 1  →  Phase 2  →  Phase 3
                ↓
            Phase 4 (паралельно з Phase 3)
                ↓
            Phase 5  →  Phase 7  →  Phase 6
```

Критичний шлях: **1 → 2 → 3** (Templates feature).  
Незалежні: Phase 4, 5, 6, 7 — можна в будь-якому порядку після Phase 2.

---

## Що НЕ робимо (out of scope)

- Viewer (`/p/:slug`, `/g/:slug`) — не чіпаємо
- Org picker screen — актуально тільки при multi-org; поки AppRedirect залишаємо як є
- Реальні deck thumbnails (потребує `puppeteer`/`playwright` для генерації PNG)
- Generate template Edge Function (потребує API key)
- Template viewer/editor

---

## Файли що зміняться

| Файл | Дія |
|---|---|
| `supabase/migrations/010_templates.sql` | NEW |
| `src/pages/ProjectView.jsx` | замінити DeckList на ProjectContent |
| `src/components/ProjectContent.jsx` | NEW |
| `src/pages/CreateTemplatePage.jsx` | NEW |
| `src/pages/BillingPage.jsx` | NEW |
| `src/layouts/OrgLayout.jsx` | +Billing item, rename Members→Team |
| `src/pages/OrgDashboard.jsx` | rename header, +deck count |
| `src/components/DeckList.jsx` | +thumbnail placeholder в DeckCard |
| `src/App.jsx` | +routes для create-template та billing |
