# Design System: Hily Presentations

> Internal presentation platform for the Hily product team. All new screens and components must conform to this document. When generating UI, read this file first.

---

## 1. Visual Theme & Atmosphere

**Vibe:** Ethereal Glass — OLED-black surfaces with luminous hairline borders, ambient radial glows, and a single desaturated violet accent. The atmosphere is clinical and premium: like a well-lit studio at night. Confident whitespace, nothing decorative for decoration's sake.

**Dials:**
- **Design Variance:** 8 — Asymmetric bento grids, offset compositions, no 3-equal-column layouts
- **Motion Intensity:** 6 — Fluid CSS cubic-bezier transitions, no cinematic scroll hijacking
- **Visual Density:** 4 — Daily app balance. Content breathes. Not sparse, not packed

---

## 2. Color Palette & Roles

### Backgrounds & Surfaces
| Name | Hex | Role |
|------|-----|------|
| **Void Black** | `#0d0d0d` | Page background — never pure `#000` |
| **Obsidian Surface** | `#111111` | Primary card / panel background |
| **Lifted Surface** | `#181818` | Hovered card, secondary panels |
| **Elevated Surface** | `#1f1f1f` | Tertiary — active states, pressed backgrounds |

### Borders
| Name | Value | Role |
|------|-------|------|
| **Hairline** | `rgba(255,255,255,0.06)` | Default border on all containers |
| **Hairline Active** | `rgba(255,255,255,0.11)` | Hovered border |

### Typography
| Name | Hex | Role |
|------|-----|------|
| **Primary Text** | `#f0f0f0` | Headings, body, active labels |
| **Secondary Text** | `#888888` | Descriptions, metadata, captions |
| **Muted Text** | `#4a4a4a` | Placeholder, disabled, eyebrow labels |

### Accent
| Name | Hex | Role |
|------|-----|------|
| **Iris Violet** | `#9b8fff` | Single accent — CTAs, active indicators, focus rings |
| **Iris Dim** | `rgba(155,143,255,0.12)` | Accent background fills, tags, subtle tints |

**Rule:** One accent color only. No neon glows. No gradient fills on text. No purple outer box-shadows.

### Deck Accent Palette (for category tagging only — not UI chrome)
| Name | Hex |
|------|-----|
| Violet | `#9b8fff` |
| Lime | `#b5e85a` |
| Blue | `#6eb5ff` |
| Coral | `#ff7a5a` |
| Pink | `#ff8ac1` |

These colors appear only in deck category tags and ambient radial glows. Never in buttons, navigation, or body text.

---

## 3. Typography

**Font:** `'Outfit', system-ui, sans-serif` — loaded from Google Fonts  
**Monospace (data/counters):** `font-variant-numeric: tabular-nums` on Outfit; no separate mono face needed at current density

### Scale
| Role | Size | Weight | Tracking | Line Height |
|------|------|--------|----------|-------------|
| Page heading | `32px` | `700` | `-0.03em` | `1.1` |
| Section heading | `20px` | `600` | `-0.02em` | `1.2` |
| Card title | `15–19px` | `600` | `-0.02em` | `1.25` |
| Body / tagline | `12–13px` | `400` | `0` | `1.5` |
| Label / eyebrow | `10–11px` | `600` | `0.08–0.1em` | `1` |
| Muted metadata | `11–12px` | `500` | `0` | `1` |

### Rules
- Never use `Inter`, `Roboto`, `Arial`, or `system-ui` as the primary font
- No serif fonts anywhere — this is a software/dashboard UI
- Eyebrow labels: `uppercase`, tight tracking, muted color — never the accent color
- Numbers in slide counters and slide thumbnails: `font-variant-numeric: tabular-nums`
- `letter-spacing: -0.02em` to `-0.03em` on all headings 16px+
- Body text max-width: ~65 characters (`max-width: 52ch`)

---

## 4. Component Stylings

### Buttons — Primary (CTA)
- White background (`#ffffff`), `#111` text
- `border-radius: 10px`, `padding: 11px 20px`, `font-size: 14px`, `font-weight: 500`
- Hover: slight box-shadow lift `0 8px 24px rgba(0,0,0,0.3)`, background `#f7f7f7`
- Active: `scale(0.98) translateY(1px)`
- No outer glows, no gradient fills

### Buttons — Accent (Take control / inline actions)
- Background: `rgba(155,143,255,0.15)`, color: `#9b8fff`
- Hover: background fills to solid `#9b8fff`, color becomes `#fff`
- `border: 1px solid rgba(155,143,255,0.25)` → hover `border-color: #9b8fff`
- `border-radius: 10px`, `padding: 5px 12px`, `font-size: 12px`

### Buttons — Ghost (Secondary actions)
- Background: transparent → hover `#181818`
- Border: `1px solid rgba(255,255,255,0.06)` → hover `rgba(255,255,255,0.11)`
- Color: `#4a4a4a` → hover `#888`
- `border-radius: 10px`, `padding: 5px 14px`, `font-size: 13px`

### Cards (Deck cards)
**Double-bezel structure:**
```
Outer shell: background rgba(255,255,255,0.03), border rgba(255,255,255,0.06), border-radius 20px, padding 3px
Inner core: background #111111, border-radius calc(20px - 3px), box-shadow inset 0 1px 0 rgba(255,255,255,0.05)
```
- Hover: inner bg → `#181818`, outer border → `rgba(255,255,255,0.11)`
- Deck accent appears as a radial glow in the top-right corner of the card (opacity 0.18, not 0 on hover)
- Arrow icon: hidden by default, slides in diagonally on hover
- Active press: `scale(0.992)`
- Transition: `all 250ms cubic-bezier(0.32, 0.72, 0, 1)`

### Top Bar (Viewer)
- `height: 52px`
- `background: rgba(13,13,13,0.80)`, `backdrop-filter: blur(20px)`
- `border-bottom: 1px solid rgba(255,255,255,0.06)`
- Three zones: left (back + slug), center (counter + presence), right (controls)
- Sticky, `z-index: 10`

### Sidebar (Thumbnails)
- `width: 164px`, `background: #111111`, `border-right: 1px solid rgba(255,255,255,0.06)`
- Each item: `border-radius: 10px`, 3px accent left-border on active
- Active background: `#1f1f1f`, active text: `#f0f0f0`
- Inactive text: `#4a4a4a` → hover `#888`
- Tabular numbers, `padding: 7px 12px`, `gap: 2px` between items

### Presence Avatars
- Size: `28×28px`, `border-radius: 50%`
- Color generated from name character code (6-color palette)
- Stacked with `margin-left: -8px`
- "You" avatar: `border: 2px solid #9b8fff`, soft glow `box-shadow: 0 0 0 1px rgba(155,143,255,0.25)`
- Others: `border: 2px solid #111111`
- Hover: tooltip above, `translateY(-2px)`

### Skeleton Loaders
- Background: `#1f1f1f`
- Shimmer: linear gradient sweep `rgba(255,255,255,0.04)`, 1.6s loop
- Shape matches exact layout of real content — no generic spinners

### Noise Overlay
- Fixed, `pointer-events: none`, `z-index: 9999`
- SVG fractalNoise, `opacity: 0.025`
- Applied only to `body::before` — never to scrolling containers

---

## 5. Layout Principles

### Page Layout
- Max-width: `1200px`, centered with `margin: 0 auto`
- Page padding: `40px` horizontal, `56px` top, `80px` bottom
- Header height: `60px` (sticky)

### Deck Grid — Asymmetric Bento
```
Row 1: [Featured card — 2fr] [Second card — 1fr]
Row 2+: CSS Grid, repeat(3, 1fr)
Gap: 12px
```
- First deck always gets `featured` treatment (larger min-height, bigger title)
- Never 3 equal-width feature cards in a single row
- Cards have variable natural height — no forced equal heights via flexbox

### Viewer Layout
```
[Top bar 52px]
[Thumbnails sidebar 164px] | [Slide frame — flex: 1]
```
- Fullscreen mode: sidebar and topbar hidden, slide fills viewport
- All heights: `100dvh` not `100vh`

### Spacing Scale
| Token | Value | Usage |
|-------|-------|-------|
| `4px` | micro | Icon gaps, tight inline spacing |
| `8px` | small | Button icon gap, avatar offset |
| `12px` | base | Grid gap, item padding vertical |
| `16px` | medium | Section padding, topbar padding |
| `20–24px` | large | Card padding |
| `28–32px` | featured | Featured card padding |
| `40px` | page | Page horizontal padding |
| `48–56px` | section | Section vertical gaps |

---

## 6. Motion & Interaction

### Easing
```css
--ease: cubic-bezier(0.32, 0.72, 0, 1);
--trans: all 250ms cubic-bezier(0.32, 0.72, 0, 1);
```
Never use `linear`, `ease`, `ease-in-out` for interactive elements.

### Entry Animations
- Page-level cards: `opacity: 0 → 1`, `translateY(16px) → 0` over `600ms` with the same cubic-bezier
- Stagger delay on list items: `calc(var(--i) * 60ms)`
- Never mount everything at once

### Interactive States
| State | Transform |
|-------|-----------|
| Hover (card) | `background` shift, border brighten |
| Hover (button) | shadow lift or fill color |
| Active/Press | `scale(0.98)` + `translateY(1px)` |
| Hover (avatar) | `translateY(-2px)` |

### Drawer / Arrow icons
- Hidden: `opacity: 0`, `translate(-4px, 4px)`
- Shown: `opacity: 1`, `translate(0, 0)`
- Transition: same `--trans`

### Performance Rules
- Animate only `transform` and `opacity` — never `top`, `left`, `width`, `height`
- `backdrop-filter` only on fixed/sticky elements — never on scrolling containers
- `will-change: transform` — only on elements actively animating
- Noise/grain — fixed `::before` pseudo-element only

---

## 7. Responsive Rules

- All multi-column layouts collapse to single column below `768px`
- No horizontal overflow on any viewport
- Headlines scale via `clamp()` on headings 24px+
- Touch targets minimum `44×44px`
- Full-height: always `min-height: 100dvh` — never `height: 100vh`
- Page padding reduces to `20px` on mobile
- Deck grid: `repeat(auto-fill, minmax(260px, 1fr))` on mobile

---

## 8. Anti-Patterns (Banned)

### Visual
- No `#000000` pure black — use `#0d0d0d`
- No neon outer glows or `box-shadow` with accent color
- No oversaturated accent colors (saturation < 80%)
- No gradient fills on text or headings
- No `backdrop-filter` on scrolling content areas
- No mixing warm and cool grays

### Typography
- No `Inter`, `Roboto`, `Arial`, `Open Sans`, `system-ui` as primary font
- No serif fonts in this UI
- No all-caps on body text
- No letter-spacing on body text (only on eyebrow labels)

### Layout
- No 3 equal-width feature card rows
- No centered hero layout
- No `height: 100vh` — use `min-height: 100dvh`
- No complex flexbox `calc()` math — use CSS Grid

### Content & Copy
- No "Elevate", "Seamless", "Unleash", "Next-Gen", "Game-changer"
- No generic names ("John Doe", "Acme Corp")
- No round fake numbers (`99.99%`, `$100.00`)
- No exclamation marks in UI messages
- No emojis anywhere (including buttons, labels, headings)
- No "Oops!" error messages — be direct

### Components
- No generic circular spinner loaders — use shimmer skeletons
- No modals for simple actions — use inline or slide-over
- No `window.alert()` — use inline error states
- No z-index values above 100 without a documented reason

---

## 9. Icon Usage

No Lucide, Feather, or Material Icons. Use SVG primitives directly — thin stroke `1.5px`, consistent sizing.

Standard icon sizes:
- Navigation / topbar: `14×14px`
- Card arrows: `12×12px`
- Empty states: `18×18px`

Stroke color follows the text color hierarchy (`#888` default, `#f0f0f0` active).
