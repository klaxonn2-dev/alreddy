/* ============================================================
   slide-templates.js
   Template functions for all 15 Hily slide types.
   Each function takes (data, accent) and returns an HTML string
   for the <section class="slide"> element.
   ============================================================ */

/* ── Hily logo SVG (wordmark) ── */
const HILY_WORDMARK = '<svg width="380" height="111" viewBox="0 0 380 111" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:180px;height:auto;"><path d="M214.794 18.76H190.431C189.416 18.79 188.601 19.6 188.573 20.61H188.567V42.94C188.521 43.94 187.677 44.75 186.651 44.75H170.983C169.929 44.75 169.068 43.89 169.068 42.84V20.67C169.068 19.64 168.247 18.8 167.215 18.77L142.841 18.76C141.792 18.76 140.942 19.6 140.925 20.65V90.03C140.925 91.08 141.78 91.94 142.841 91.94H167.18C168.224 91.92 169.068 91.07 169.068 90.03V68.43H169.073C169.125 67.43 169.94 66.64 170.943 66.62H186.691C187.7 66.64 188.521 67.43 188.567 68.43V90.03C188.567 91.08 189.428 91.94 190.488 91.94H214.794C215.837 91.94 216.692 91.1 216.715 90.07V20.65C216.704 19.61 215.849 18.76 214.794 18.76Z" fill="#1C1823"/><path d="M247.047 16.34C244.493 14.1 241.362 13.02 237.474 13.02C233.586 13.02 230.455 14.1 227.901 16.34C225.438 18.5 224.241 21.16 224.241 24.47C224.241 27.78 225.449 30.19 227.93 32.31C230.524 34.52 233.643 35.59 237.474 35.59C241.305 35.59 244.424 34.52 247.018 32.31C249.498 30.19 250.707 27.63 250.707 24.47C250.707 21.31 249.51 18.5 247.047 16.34Z" fill="#1C1823"/><path d="M248.581 44.93H225.952C224.937 44.93 224.099 45.72 224.042 46.72H224.036V90.05C224.036 91.1 224.897 91.96 225.952 91.96H248.581C249.642 91.96 250.497 91.1 250.497 90.05V46.83C250.497 45.78 249.642 44.93 248.581 44.93Z" fill="#1C1823"/><path d="M284.709 17.33C284.709 17.29 284.698 17.25 284.698 17.2V17.14H284.692C284.59 16.17 283.786 15.42 282.799 15.42H260.159C259.098 15.42 258.237 16.27 258.237 17.33V90.03C258.237 91.09 259.098 91.94 260.159 91.94H282.799C283.792 91.94 284.607 91.19 284.704 90.22L284.715 90.03V17.45C284.704 17.41 284.715 17.38 284.715 17.33H284.709Z" fill="#1C1823"/><path d="M354.799 29.67H331.463C330.625 29.69 329.912 30.25 329.673 31.01L329.61 31.23C329.399 31.99 324.861 49.32 324.861 49.32C324.57 50.41 323.618 51.14 322.489 51.14C321.36 51.18 320.402 50.42 320.105 49.35L315.094 31.22L315.065 31.1L315.003 30.89C314.797 30.17 314.142 29.67 313.389 29.67H290.093C289.819 29.67 289.397 29.79 289.175 29.96C288.639 30.37 288.456 30.9 288.479 31.49L288.473 31.59C288.473 31.77 288.508 31.95 288.559 32.12L288.576 32.2L289.123 33.73L307.653 77.15C308.132 78.28 308.138 79.57 307.665 80.69L307.471 81.16C305.162 86.62 303.212 91.23 301.593 95.05C301.49 95.29 301.433 95.54 301.433 95.81C301.433 96.84 302.254 97.68 303.28 97.71L328.065 97.72C328.846 97.72 329.513 97.25 329.809 96.59L329.844 96.5L356.549 32.37L356.561 32.33C356.652 32.11 356.709 31.86 356.709 31.59C356.709 30.54 355.854 29.68 354.793 29.68L354.799 29.67Z" fill="#1C1823"/><path d="M112.556 56.15C112.573 40.86 109.891 19.05 95.759 12.75C91.252 10.8 85.966 10.77 81.707 12.98C75.101 16.13 73.28 23.89 68.659 29.1C66.07 31.95 61.58 33.35 58.085 31.3C54.62 29.19 53.026 24.88 51.399 21.28C49.105 15.89 46.98 10.27 43.043 6.06C36.031-1.72 22.979-2.03 14.93 5.25C-0.867 19.38-1.36 51.73 1.11 73.07C2.78 85.52 6.325 100.05 17.94 107.57C25.23 112.22 35.083 111.61 41.398 106.14C46.63 101.7 49 94.84 51.719 88.56C53.275 85.16 54.906 81.07 58.296 79.19C61.85 77.24 66.218 78.77 68.785 81.63C73.469 87.08 75.32 95.03 82.374 98C87.243 100.23 93.297 99.71 97.96 96.71C110.068 88.65 112.138 71.43 112.56 56.2V56.16L112.556 56.15Z" fill="#1C1823"/><path d="M371 29.41C365.68 29.41 361.91 26.05 361.91 21.29C361.91 16.56 365.68 13.2 371 13.2C376.26 13.2 380 16.52 380 21.29C380 26.05 376.26 29.41 371 29.41ZM371 27.7C375.02 27.7 377.92 25.04 377.92 21.29C377.92 17.57 375.02 14.91 371 14.91C366.92 14.91 364.05 17.57 364.05 21.29C364.05 25.04 366.92 27.7 371 27.7ZM367.86 25.4V17.18H371.39C373.39 17.18 374.71 17.94 374.71 19.32C374.71 20.53 373.67 21.16 372.56 21.32C373.74 21.49 374.33 22.04 374.4 23.1C374.43 24.15 374.46 25.13 374.74 25.4H372.7C372.46 25.04 372.42 24.38 372.42 23.42C372.39 22.44 371.9 22.08 370.87 22.08H369.86V25.4H367.86ZM369.86 20.6H371.28C372.11 20.6 372.63 20.14 372.63 19.55C372.63 18.92 372.08 18.56 371.28 18.56H369.86V20.6Z" fill="#1C1823"/></svg>';


/* ── HTML escape helper ── */
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ── Color helpers ── */
function accentVar(accent) {
  if (!accent) return 'var(--hily-violet)';
  if (accent.startsWith('#') || accent.startsWith('rgb')) return accent;
  return 'var(--hily-' + accent + ')';
}

/* ── Seeded PRNG (LCG) — deterministic random from a string ── */
function seededRand(str) {
  var s = 0;
  for (var i = 0; i < str.length; i++) {
    s = (s * 31 + str.charCodeAt(i)) >>> 0;
  }
  return function() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ── Unique-ID counter for inline scripts ── */
let _uid = 0;
function uid(prefix) { return (prefix || 'el') + '-' + (++_uid); }

/* ============================================================
   SlideTemplates
   ============================================================ */
const SlideTemplates = {

  /* ──────────────────────────────────────────────────────────
     1. TITLE
     data: { heading, subtitle?, accent? }
     ────────────────────────────────────────────────────────── */
  title(data, accent) {
    const bg = accentVar(data.accent || accent || 'violet');
    const id = uid('title-pill');
    const headingParts = esc(data.heading).replace(/\n/g, '<br>');
    let pill = '';
    if (data.subtitle) {
      const rng = seededRand(data.heading + '|' + data.subtitle);
      const o = Math.round(rng() * 240) - 120;
      const rot = (rng() * 5 + 5) * (rng() < 0.5 ? -1 : 1);
      pill = `<span style="position:absolute;bottom:10px;left:50%;padding:8px 24px;background:var(--hily-lime);color:#1C1823;font-size:22px;font-weight:700;border-radius:var(--radius-pill);white-space:nowrap;transform:translateX(calc(-50% + ${o}px)) rotate(${rot.toFixed(2)}deg);">${esc(data.subtitle)}</span>`;
    }
    return `<section class="slide">
        <div class="slide-content slide-title" style="background:${bg};align-items:center;justify-content:center;position:relative;">
          <div class="title-logo" style="position:absolute;top:80px;left:50%;transform:translateX(-50%);">
            ${HILY_WORDMARK}
          </div>
          <div style="text-align:center;position:relative;">
            <h1 class="title-heading" style="color:#1C1823;font-size:140px;line-height:0.95;">${headingParts}</h1>
            ${pill}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     2. SECTION-DIVIDER-COLOR
     data: { heading?, accent }
     ────────────────────────────────────────────────────────── */
  'section-divider-color'(data, accent) {
    const bg = accentVar(data.accent || accent || 'violet');
    const heading = data.heading ? esc(data.heading).replace(/\n/g, '<br>') : '';
    return `<section class="slide">
        <div class="slide-content slide-section-color" style="background:${bg};">
          <h2 class="section-title" style="color:var(--hily-bg-dark);">${heading}</h2>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     3. SECTION-DIVIDER-DARK
     data: { heading, subheading? }
     ────────────────────────────────────────────────────────── */
  'section-divider-dark'(data, accent) {
    const ac = accentVar(accent || 'violet');
    const subLine = data.subheading
      ? `<p style="font-size:24px;color:var(--hily-text-secondary);margin-top:16px;">${esc(data.subheading)}</p>`
      : '';
    return `<section class="slide">
        <div class="slide-content slide-section-dark" style="background:var(--hily-bg-dark);">
          <span class="section-label" style="color:${ac};">${esc(data.heading)}</span>
          <h2 class="section-title" style="color:white;">${esc(data.heading)}</h2>
          ${subLine}
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     4. WHAT-WHY
     data: { tag, tag_color, heading, what, why[] }
     ────────────────────────────────────────────────────────── */
  'what-why'(data, accent) {
    const tagBg = accentVar(data.tag_color || accent || 'lime');
    const whyItems = (data.why || []).map(w => `<li>${esc(w)}</li>`).join('');
    return `<section class="slide">
        <div class="slide-content slide-what-why" style="background:var(--hily-bg-dark);">
          <div class="ww-left">
            <span class="feature-tag" style="background:${tagBg};color:#1C1823;">${esc(data.tag)}</span>
            <h2 class="slide-heading">${esc(data.heading)}</h2>
          </div>
          <div class="ww-right">
            <div class="ww-section"><h3 class="ww-label">What?</h3><p class="ww-text">${esc(data.what)}</p></div>
            <div class="ww-section"><h3 class="ww-label">Why?</h3><ul class="ww-list">${whyItems}</ul></div>
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     5. RESULTS
     data: { heading, subheading?,
             control: { label, value, metric },
             treatment: { label, value, metric, delta, outcome },
             confidence? }
     ────────────────────────────────────────────────────────── */
  results(data /*, accent */) {
    const outcome = (data.treatment.outcome || 'win').toLowerCase();
    const isWin = outcome === 'win';
    const outcomeClass = isWin ? 'win' : 'fail';
    const badgeClass = isWin ? 'badge-win' : 'badge-fail';
    const deltaClass = (data.treatment.delta || '').startsWith('-') ? 'negative' : 'positive';

    const sub = data.subheading
      ? `<p class="slide-subheading">${esc(data.subheading)}</p>`
      : '';
    const conf = data.confidence
      ? `<p class="confidence">${esc(data.confidence)}</p>`
      : '';

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);align-items:center;justify-content:center;">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          ${sub}
          <div class="metric-cards">
            <div class="metric-card"><span class="card-label">${esc(data.control.label)}</span><div class="metric-value" data-target="${esc(data.control.value)}">${esc(data.control.value)}</div><div class="metric-label">${esc(data.control.metric)}</div></div>
            <div class="metric-card ${outcomeClass}"><div class="badge ${badgeClass}">${esc(outcome.charAt(0).toUpperCase() + outcome.slice(1))}</div><span class="card-label">${esc(data.treatment.label)}</span><div class="metric-value" data-target="${esc(data.treatment.value)}">${esc(data.treatment.value)}</div><div class="metric-label">${esc(data.treatment.metric)}</div><div class="metric-delta ${deltaClass}">${esc(data.treatment.delta)}</div></div>
          </div>
          ${conf}
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     6. METRIC-GRID
     data: { heading, outcome,
             metrics: [{ label, control, treatment, delta }] }
     ────────────────────────────────────────────────────────── */
  'metric-grid'(data /*, accent */) {
    const outcome = (data.outcome || 'win').toLowerCase();
    const outcomeClass = outcome === 'win' ? 'win' : 'fail';

    const cells = (data.metrics || []).map(m => {
      const deltaClass = (m.delta || '').startsWith('-') || (m.delta || '').startsWith('\u2212') ? 'negative' : 'positive';
      return `<div class="mg-cell"><span class="mg-label">${esc(m.label)}</span><div class="mg-values"><span class="mg-control" data-target="${esc(m.control)}">${esc(m.control)}</span><span class="mg-treatment" data-target="${esc(m.treatment)}">${esc(m.treatment)}</span></div><span class="mg-delta ${deltaClass}">${esc(m.delta)}</span></div>`;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);align-items:center;justify-content:center;">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="mg-outcome ${outcomeClass}">${esc(outcome.charAt(0).toUpperCase() + outcome.slice(1))}</div>
          <div class="metric-grid-row">
            ${cells}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     7. FEATURE-INTRO
     data: { tag, tag_color, heading, description, mockup? }
     ────────────────────────────────────────────────────────── */
  'feature-intro'(data, accent) {
    const tagBg = accentVar(data.tag_color || accent || 'pink');
    const mockupContent = data.mockup
      ? `<img src="${esc(data.mockup)}" alt="" style="width:100%;height:100%;object-fit:cover;">`
      : '<div class="screen-placeholder" style="background:linear-gradient(135deg,#FF7AD9,#AB8CFF);"></div>';

    return `<section class="slide">
        <div class="slide-content slide-feature" style="background:var(--hily-bg-dark);">
          <div class="feature-text">
            <span class="feature-tag" style="background:${tagBg};color:#1C1823;">${esc(data.tag)}</span>
            <h2 class="slide-heading">${esc(data.heading)}</h2>
            <p class="feature-description">${esc(data.description)}</p>
          </div>
          <div class="phone-mockup"><div class="notch"></div><div class="screen">${mockupContent}</div></div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     8. FEATURE-FLOW
     data: { heading, steps: [{ title, description }] }
     ────────────────────────────────────────────────────────── */
  'feature-flow'(data, accent) {
    const ac = accentVar(accent || 'violet');
    const stepsHtml = (data.steps || []).map((s, i, arr) => {
      const step = `<div class="flow-step"><div class="step-number" style="background:${ac};">${i + 1}</div><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p></div>`;
      const connector = i < arr.length - 1 ? '<div class="flow-connector"></div>' : '';
      return step + connector;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);align-items:center;">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="flow-steps">
            ${stepsHtml}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     9. LIMITS
     data: { heading, tag?, tag_color?,
             tiers: [{ label, value, highlighted? }],
             offer?: { label, text } }
     ────────────────────────────────────────────────────────── */
  limits(data, accent) {
    const tagBg = accentVar(data.tag_color || accent || 'violet');
    const tagHtml = data.tag
      ? `<span class="feature-tag" style="background:${tagBg};color:#1C1823;">${esc(data.tag)}</span>`
      : '';

    const tiersHtml = (data.tiers || []).map(t => {
      const hl = t.highlighted ? ' highlighted' : '';
      return `<div class="limit-tier${hl}"><span class="tier-label">${esc(t.label)}</span><span class="tier-value">${esc(t.value)}</span></div>`;
    }).join('');

    const offerHtml = data.offer
      ? `<div class="limits-offer"><span class="offer-tag">${esc(data.offer.label)}</span><span class="offer-text">${esc(data.offer.text)}</span></div>`
      : '';

    return `<section class="slide">
        <div class="slide-content slide-limits" style="background:var(--hily-bg-dark);">
          <div class="limits-left">
            ${tagHtml}
            <h2 class="slide-heading">${esc(data.heading)}</h2>
          </div>
          <div class="limits-right">
            <div class="limits-tiers">${tiersHtml}</div>
            ${offerHtml}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     10. BEFORE-AFTER
     data: { heading,
             before: { label, description/items[] },
             after:  { label, description/items[] } }
     ────────────────────────────────────────────────────────── */
  'before-after'(data /*, accent */) {
    function sideItems(side) {
      if (side.items && side.items.length) {
        return side.items.map(it => `<div class="compare-item">${esc(it)}</div>`).join('');
      }
      if (side.description) {
        return `<div class="compare-item">${esc(side.description)}</div>`;
      }
      return '';
    }

    return `<section class="slide">
        <div class="slide-content slide-before-after" style="background:var(--hily-bg-dark);">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="compare-row">
            <div class="compare-side"><span class="compare-label before">${esc(data.before.label)}</span><div class="compare-items">${sideItems(data.before)}</div></div>
            <div class="compare-arrow">\u2192</div>
            <div class="compare-side"><span class="compare-label after">${esc(data.after.label)}</span><div class="compare-items">${sideItems(data.after)}</div></div>
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     11. OKR
     data: { heading, items: [{ title, value (0-100), status }] }
     status: "on-track" | "at-risk" | "behind"
     ────────────────────────────────────────────────────────── */
  okr(data /*, accent */) {
    const rows = (data.items || []).map(item => {
      const status = (item.status || 'on-track').toLowerCase();
      const val = Number(item.value) || 0;
      return `<div class="okr-item"><div class="okr-header"><span class="okr-title">${esc(item.title)}</span><span class="okr-value ${status}" data-target="${val}">${val}%</span></div><div class="progress-bar"><div class="progress-fill ${status}" style="width:${val}%" data-target-width="${val}"></div></div></div>`;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="okr-list">
            ${rows}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     12. CHART
     data: { heading, subheading?, chart_type,
             data: [{ label, value, highlight? }] }
     Currently supports: "bar"
     ────────────────────────────────────────────────────────── */
  chart(data /*, accent */) {
    const sub = data.subheading
      ? `<p class="slide-subheading">${esc(data.subheading)}</p>`
      : '';

    // Find max value for height scaling
    const values = (data.data || []).map(d => parseFloat(d.value) || 0);
    const maxVal = Math.max(...values, 1);

    const bars = (data.data || []).map(d => {
      const numVal = parseFloat(d.value) || 0;
      const pct = Math.round((numVal / maxVal) * 100);
      const hl = d.highlight ? ' highlight' : '';
      return `<div class="bar${hl}" style="height:${pct}%;" data-label="${esc(d.label)}" data-value="${esc(d.value)}"></div>`;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          ${sub}
          <div class="chart-container"><div class="bar-chart">
            ${bars}
          </div></div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     13. PLANS
     data: { heading, items: [{ title, description, status }] }
     status: "planned" | "in-progress"
     ────────────────────────────────────────────────────────── */
  plans(data, accent) {
    const ac = accentVar(accent || 'lime');
    const cards = (data.items || []).map(item => {
      const statusClass = (item.status || 'planned').toLowerCase().replace(/\s+/g, '-');
      const statusLabel = statusClass === 'in-progress' ? 'In Progress' : 'Planned';
      return `<div class="plan-card"><span class="plan-tag" style="background:${ac};">${esc(item.title)}</span><h3 class="plan-title">${esc(item.title)}</h3><p class="plan-desc">${esc(item.description)}</p><span class="plan-status ${statusClass}">${statusLabel}</span></div>`;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="plans-grid">
            ${cards}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     14. TEAM-GRID
     data: { heading, members: [{ name, role, emoji }] }
     ────────────────────────────────────────────────────────── */
  'team-grid'(data, accent) {
    const colors = [
      'var(--hily-violet)', 'var(--hily-blue)', 'var(--hily-pink)',
      'var(--hily-coral)', 'var(--hily-lime)', 'var(--hily-violet)'
    ];
    const members = (data.members || []).map((m, i) => {
      const bg = colors[i % colors.length];
      return `<div class="team-member"><div class="member-avatar" style="background:${bg};">${esc(m.emoji || '')}</div><span class="member-name">${esc(m.name)}</span><span class="member-role">${esc(m.role)}</span></div>`;
    }).join('\n            ');

    return `<section class="slide">
        <div class="slide-content" style="background:var(--hily-bg-dark);align-items:center;">
          <h2 class="slide-heading">${esc(data.heading)}</h2>
          <div class="team-grid">
            ${members}
          </div>
        </div>
      </section>`;
  },

  /* ──────────────────────────────────────────────────────────
     15. CLOSING
     data: { heading?, subheading? }
     ────────────────────────────────────────────────────────── */
  closing(data, accent) {
    const bg = accentVar(accent || 'violet');
    const heading = data.heading || 'Thank you';
    const sub = data.subheading
      ? `<p class="closing-sub" style="color:rgba(28,24,35,0.6);">${esc(data.subheading)}</p>`
      : '';
    return `<section class="slide">
        <div class="slide-content slide-closing" style="background:${bg};">
          <div class="closing-center">
            <svg class="closing-logo" viewBox="0 0 127 126" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:80px;height:80px;color:#1C1823;"><path d="M126.522 63.7746C126.541 46.4015 123.527 21.6391 107.641 14.4817C102.575 12.271 96.6326 12.2331 91.8456 14.7373C84.4196 18.3208 82.3725 27.1303 77.1778 33.0522C74.2681 36.2854 69.2208 37.8807 65.2924 35.5517C61.3968 33.1564 59.6052 28.2522 57.7759 24.167C55.1978 18.0462 52.8096 11.6603 48.3833 6.87919C40.5021-1.95401 25.8298-2.30425 16.7828 5.9656C-0.974728 22.0131-1.52919 58.7562 1.24795 82.989C3.12463 97.133 7.11025 113.631 20.1665 122.17C28.3605 127.453 39.4358 126.762 46.535 120.551C52.4162 115.5 55.08 107.718 58.1363 100.584C59.8855 96.7218 61.7195 92.073 65.5295 89.9378C69.5244 87.7226 74.4339 89.4642 77.3204 92.7122C82.5855 98.8986 84.6663 107.927 92.5944 111.302C98.0686 113.839 104.874 113.243 110.115 109.843C123.726 100.679 126.053 81.1234 126.526 63.8314C126.526 63.8122 126.526 63.7978 126.526 63.7794L126.522 63.7746Z" fill="currentColor"/></svg>
            <h2 class="closing-message" style="color:#1C1823;">${esc(heading)}</h2>
            ${sub}
          </div>
        </div>
      </section>`;
  }
};

/* ── Export ── */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SlideTemplates, esc };
}
if (typeof window !== 'undefined') {
  window.SlideTemplates = SlideTemplates;
  window.escSlide = esc;
}
