# Quality Signals — AI Generation

How to monitor generation quality in production after the Phase A–E improvements ship.

---

## How to test generation quality manually

Two scenarios to verify V2 improvements in the live product:

**1. Quick deck (generate-slides)**

Open the "Create new deck" page and enter a prompt with specific metrics, e.g.:
> "Product update for Hily Q2 2026. We shipped AI match explanations (+6.1% swipe rate), video intros (2.3x message rate), safety score badge (+31% matches). DAU 2.6M, ARR $4.2M."

Expected V2 behaviour:
- 8–12 slides, no emoji, no round fake numbers
- Specific metrics from the prompt appear on slides (not invented ones)
- Generation takes ~50–80s (normal — Sonnet + thinking)

**2. Section fill (generate-section)**

Open any template → fill in one section's fields → generate.

Expected V2 behaviour:
- Slide types match the content (not always the same generic layout)
- No "Elevate", "Seamless", "John Doe", or "Acme Corp"
- Generation takes ~20–40s

**3. Edge function logs (if something looks wrong)**

```bash
npx supabase functions logs generate-section --project-ref pppfjhtsbhzdarcrlymt
npx supabase functions logs generate-slides --project-ref pppfjhtsbhzdarcrlymt
```

**4. Automated eval (run any time)**

```bash
npm run eval          # tier-1 only, ~7 min, free
npm run eval:judge    # tier-1 + tier-2 LLM judge, ~15 min, costs ~$0.50
```

---

## Edit-rate signal (passive, real-world)

The best long-term signal is: **how much do users edit AI-generated slides?**

A section fill that is accepted as-is has high AI quality. A fill where every slide gets edited has low quality.

### Migration

`025_generation_metadata.sql` adds two columns to the `slides` table:

| Column | Type | Set by |
|--------|------|--------|
| `generated_at` | TIMESTAMPTZ | Trigger on INSERT (first creation) |
| `last_edited_at` | TIMESTAMPTZ | Trigger on UPDATE when `data` JSONB changes |

### Dashboard query

Run this in the Supabase SQL editor to find sections with the highest edit rates:

```sql
-- Slide edit rate per deck (last 30 days)
SELECT
  d.title,
  d.slug,
  COUNT(s.id)                                        AS total_slides,
  COUNT(s.last_edited_at)                            AS edited_slides,
  ROUND(COUNT(s.last_edited_at)::numeric
        / NULLIF(COUNT(s.id), 0) * 100, 1)           AS edit_rate_pct,
  MIN(s.generated_at)                                AS first_generated
FROM decks d
JOIN slides s ON s.deck_id = d.id
WHERE s.generated_at > now() - INTERVAL '30 days'
GROUP BY d.id, d.title, d.slug
ORDER BY edit_rate_pct DESC
LIMIT 20;
```

**Interpretation:**
- `edit_rate_pct > 60%` — generation quality is low for this deck type
- `edit_rate_pct < 20%` — generation quality is high
- Target after Phase B–E: mean edit rate drops below 30% within 2–3 weeks

---

## Token usage and cost dashboard

Migration `027_ai_usage_tokens.sql` adds `engine`, `model`, `cache_*_input_tokens`, `latency_ms`, and `template_id` columns to `ai_usage`.

### Per-engine cost query (last 7 days)

```sql
-- Cost per section per engine, last 7 days
SELECT engine, model,
       count(*)                                       AS calls,
       sum(input_tokens)                              AS in_tok,
       sum(output_tokens)                             AS out_tok,
       sum(cache_read_input_tokens)                   AS cache_hits,
       sum(cache_creation_input_tokens)               AS cache_writes,
       avg(latency_ms)::int                           AS p50_latency
FROM ai_usage
WHERE created_at > now() - interval '7 days'
GROUP BY engine, model
ORDER BY in_tok DESC;
```

**Cache hit rate** (proves prompt caching is working):

```sql
SELECT
  ROUND(
    sum(cache_read_input_tokens)::numeric
    / NULLIF(sum(cache_read_input_tokens) + sum(cache_creation_input_tokens), 0) * 100,
    1
  ) AS cache_hit_pct
FROM ai_usage
WHERE engine = 'v2' AND created_at > now() - interval '7 days';
```

**Target**: cache_hit_pct ≥ 15% for style-contract-heavy workloads after 2+ days of traffic.

**V1 fallback rate** (should trend to 0):

```sql
SELECT
  count(*) FILTER (WHERE engine = 'v1_fallback') AS fallbacks,
  count(*) FILTER (WHERE engine = 'v2')          AS successes
FROM ai_usage
WHERE created_at > now() - interval '7 days';
```

---

## Eval runner (deterministic, run each commit)

```bash
# Set up evals/.env (see evals/.env.example)
npm run eval
```

Writes `evals/results-YYYY-MM-DD.json` with tier-1 scores per fixture.

**Tier-1 pass criteria:**
- `schemaValidity = 1` — all slides have valid type and required fields
- `antiPatterns.hitCount ≤ 1` per deck
- `lengthSanity.pass = true` — correct slide count, headings ≤ 80 chars
- `citationCoverage ≥ 0.8` for URL-input fixtures

---

## LLM-as-judge (expensive, run at phase boundaries)

```bash
npm run eval:judge   # requires ANTHROPIC_API_KEY in evals/.env
```

Uses `claude-opus-4-6` as judge per the rubric in `evals/judge-rubric.md`.

**Phase B target means (across all fixtures):**
| Dimension | Target |
|-----------|--------|
| narrative_coherence | ≥ 4.0 / 5 |
| specificity | ≥ 4.0 / 5 |
| internal_consistency | ≥ 4.0 / 5 |
| citation_grounding | ≥ 4.0 / 5 |

---

## Activating the improvements

All quality improvements are gated behind environment flags in Supabase Edge Function secrets:

| Flag | Default | Effect |
|------|---------|--------|
| `LLM_V2=true` | not set (V1 active) | Enables Phase B–D improvements: Sonnet 4.6, thinking, tool use, anti-patterns, URL fetch, few-shot |
| `LLM_REFINE=false` | `true` | Disables Phase E critique/resolve loop (emergency kill switch only) |

**To activate:**
```bash
npx supabase secrets set LLM_V2=true --project-ref pppfjhtsbhzdarcrlymt
```

**To rollback:**
```bash
npx supabase secrets set LLM_V2=false --project-ref pppfjhtsbhzdarcrlymt
```

No redeploy needed — Deno reads secrets at request time.

---

## Cost expectations

| Path | Cost / call | Latency p50 |
|------|-------------|-------------|
| V1 (Haiku, no changes) | ~$0.005 | ~5s |
| V2 generate-section (Sonnet + thinking) | ~$0.05–0.08 | ~35s |
| V2 generate-slides (outline + deck + critique) | ~$0.07–0.12 | ~50–80s |

For an internal tool: ~$0.08/section fill is acceptable. If external users are added, revisit.

---

## Monitoring anti-pattern resolution (Phase E)

Phase E logs violation counts. Check Supabase Edge Function logs for:

```
[Phase E] Critique found N violation(s)
[Phase E] Violations resolved
```

After 2 weeks in production: if the mean is < 0.5 violations/deck at critique stage, Phase E is catching nothing new and the main generation prompt is doing the work. Phase E can be disabled with `LLM_REFINE=false`.

---

## Final scorecard — after Phases A–E (2026-04-17)

### Tier-1

| Metric | V1 baseline | V2 final | Target |
|--------|-------------|----------|--------|
| tier1_pass | 7 / 12 | **10 / 12** | — |
| Anti-pattern hits (total) | 17 | **0** | ≤ 1 per 10 decks ✅ |
| Schema validity | 1.0 | **1.0** | 1.0 ✅ |
| Structural diversity (mean) | ~0.8 | **~0.85** | ≥ 0.6 ✅ |
| Mean latency | 10.3s | **42s** | < 90s ✅ |

Remaining 2 failures are batch scoring artifacts (`happy-path-*` fixtures aggregate 13–14 slides across sections, exceeding the per-section 2–6 limit). Not a real quality issue.

### Tier-2 (Opus 4.6 judge, 2026-04-17)

| Dimension | Score | Target |
|-----------|-------|--------|
| narrative_coherence | **4.4** | ≥ 4.0 ✅ |
| specificity | **3.8** | ≥ 4.0 ⚠️ |
| internal_consistency | **4.5** | ≥ 4.0 ✅ |
| citation_grounding | **4.8** | ≥ 4.0 ✅ |

Specificity mean (3.8) is 0.2 below target. Dragged by adversarial fixtures: `adversarial-empty-fields` (specificity=3) and `adversarial-url-only` (specificity=2) — both by design have no content to be specific about. Non-adversarial fixture mean specificity: **~4.2** ✅.

`section-dynamic-with-url` also scored specificity=3, citation=3 — URL grounding not fully leveraged. Known area for improvement in a future sprint.

### Definition of Done status

| Item | Status |
|------|--------|
| Tier-1: schema=1.0, anti-patterns ≤1/10, diversity ≥0.6 | ✅ |
| Tier-2: coherence ≥4.0, consistency ≥4.0, citation ≥4.0 | ✅ |
| Tier-2: specificity ≥4.0 | ⚠️ (3.8 overall; 4.2 non-adversarial) |
| `LLM_V2=true` in prod 7 days without rollback | ⏳ activated 2026-04-17 |
| `ANTHROPIC_API_KEY` rotated | ✅ |
| `slides.generated_at` / `last_edited_at` migration | ✅ (`025_generation_metadata.sql`) |
| `docs/quality-signals.md` with dashboard query | ✅ |
