/**
 * evals/run.ts — Phase A eval runner.
 *
 * Usage:
 *   npm run eval                  # tier-1 only (cheap, run every commit)
 *   npm run eval:judge            # tier-1 + tier-2 (expensive, run at phase boundaries)
 *   npm run eval -- --keep-fixtures  # skip cleanup (debug: inspect test data in DB)
 *
 * Required env (set in evals/.env or shell):
 *   SUPABASE_URL            e.g. https://xxx.supabase.co
 *   SUPABASE_ANON_KEY       anon/publishable key
 *   TEST_USER_EMAIL         a real user in the project
 *   TEST_USER_PASSWORD
 *   TEST_PROJECT_ID         UUID of a real project the test user is a member of
 *   ANTHROPIC_API_KEY       only needed for --judge flag
 */

import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { scoreTier1, type Slide } from './score.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const __dir = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dir, 'fixtures');
const RESULTS_PATH = join(__dir, `results-${new Date().toISOString().slice(0, 10)}.json`);
const RUN_JUDGE      = process.argv.includes('--judge');
const KEEP_FIXTURES  = process.argv.includes('--keep-fixtures');

function env(key: string, required = true): string {
  const val = process.env[key];
  if (!val && required) {
    console.error(`Missing env var: ${key}`);
    process.exit(1);
  }
  return val ?? '';
}

// Load evals/.env if present
try {
  const envPath = join(__dir, '.env');
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Z_][A-Z_0-9]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env file, rely on shell env */ }

const SUPABASE_URL          = env('SUPABASE_URL');
const SUPABASE_ANON_KEY     = env('SUPABASE_ANON_KEY');
const SUPABASE_SERVICE_KEY  = env('SUPABASE_SERVICE_ROLE_KEY');  // used for DB setup/teardown (bypasses RLS)
const TEST_EMAIL            = env('TEST_USER_EMAIL');
const TEST_PASSWORD         = env('TEST_USER_PASSWORD');
const TEST_PROJECT_ID       = env('TEST_PROJECT_ID');
const ANTHROPIC_KEY         = env('ANTHROPIC_API_KEY', RUN_JUDGE);

const FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
async function getJwt(): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Auth failed: ${err}`);
  }
  const data = await res.json();
  return data.access_token;
}

// ---------------------------------------------------------------------------
// Supabase REST helpers
// ---------------------------------------------------------------------------

// Service role headers — bypass RLS, used only for test data setup/teardown
function adminHeaders() {
  return {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    'Prefer': 'return=representation',
  };
}

async function dbInsert(table: string, row: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`INSERT ${table} failed: ${await res.text()}`);
  const data = await res.json();
  return Array.isArray(data) ? data[0] : data;
}

async function dbDelete(table: string, id: string): Promise<void> {
  await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
}

async function dbFetch(path: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: adminHeaders(),
  });
  if (!res.ok) throw new Error(`GET ${path} failed: ${await res.text()}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Edge function callers
// ---------------------------------------------------------------------------
async function callGenerateSlides(prompt: string, accent: string, jwt: string): Promise<Slide[]> {
  const res = await fetch(`${FUNCTIONS_URL}/generate-slides`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${jwt}` },
    body: JSON.stringify({ prompt, project_id: TEST_PROJECT_ID, accent }),
  });
  if (!res.ok) throw new Error(`generate-slides failed: ${await res.text()}`);
  const { deck_id } = await res.json();

  // Fetch slides via service role (bypasses RLS for read)
  const rows = await dbFetch(`slides?deck_id=eq.${deck_id}&order=position.asc`) as Array<{ slide_type: string; data: unknown }>;
  return rows.map(r => ({ type: r.slide_type, data: r.data as Record<string, unknown> }));
}

async function callGenerateSection(setup: {
  ai_prompt: string;
  fields_definition: unknown[];
  team_name: string;
  team_accent: string;
  inputs: Record<string, string>;
}, jwt: string): Promise<{ slides: Slide[]; engine_used: string }> {
  // 1. Create test data via service role (bypasses RLS)
  const template = await dbInsert('templates', {
    name: `__eval_${Date.now()}`,
    slug: `eval-${Date.now()}`,
    project_id: TEST_PROJECT_ID,
    team_configs: [{ name: setup.team_name, accent: setup.team_accent, cover_url: '' }],
  });

  const section = await dbInsert('template_sections', {
    template_id: template.id,
    order_index: 0,
    name: 'eval-section',
    type: 'dynamic',
    fields_definition: setup.fields_definition,
    ai_prompt: setup.ai_prompt,
  });

  const fill = await dbInsert('section_fills', {
    template_section_id: section.id,
    team_name: setup.team_name,
    status: 'draft',
    inputs: setup.inputs,
  });

  // 2. Call generate-section with user JWT (function checks membership)
  const res = await fetch(`${FUNCTIONS_URL}/generate-section`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${jwt}` },
    body: JSON.stringify({ section_fill_id: fill.id }),
  });

  let slides: Slide[] = [];
  let engine_used = 'unknown';
  if (res.ok) {
    const respJson = await res.json().catch(() => ({}));
    engine_used = (respJson as { engine_used?: string }).engine_used ?? 'unknown';
    const [fillRow] = await dbFetch(`section_fills?id=eq.${fill.id}`) as Array<{ slides: Slide[] }>;
    slides = fillRow?.slides ?? [];
  } else {
    console.warn(`  generate-section returned error: ${await res.text()}`);
  }

  // 3. Cleanup — skip when --keep-fixtures is set (useful for debugging)
  if (!KEEP_FIXTURES) {
    try { await dbDelete('section_fills', fill.id as string); } catch (e) { console.error('  cleanup section_fills failed:', e); }
    try { await dbDelete('template_sections', section.id as string); } catch (e) { console.error('  cleanup template_sections failed:', e); }
    try { await dbDelete('templates', template.id as string); } catch (e) { console.error('  cleanup templates failed:', e); }
  }

  return { slides, engine_used };
}

// ---------------------------------------------------------------------------
// Tier-2 LLM judge
// ---------------------------------------------------------------------------
async function runJudge(fixtureId: string, slides: Slide[], urlInputs: string[]): Promise<Record<string, unknown>> {
  const rubricPath = join(__dir, 'judge-rubric.md');
  const rubric = readFileSync(rubricPath, 'utf8');
  const systemSection = rubric.match(/## System prompt \(paste into judge call\)\s*```\n([\s\S]*?)\n```/)?.[1] ?? '';

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-opus-4-6',
      max_tokens: 1024,
      system: systemSection,
      tools: [{
        name: 'emit_evaluation',
        description: 'Return structured quality scores',
        input_schema: {
          type: 'object',
          required: ['fixture_id', 'narrative_coherence', 'specificity', 'internal_consistency', 'citation_grounding', 'rationale'],
          properties: {
            fixture_id:            { type: 'string' },
            narrative_coherence:   { type: 'integer', minimum: 1, maximum: 5 },
            specificity:           { type: 'integer', minimum: 1, maximum: 5 },
            internal_consistency:  { type: 'integer', minimum: 1, maximum: 5 },
            citation_grounding:    { type: 'integer', minimum: 1, maximum: 5 },
            rationale:             { type: 'string' },
            worst_slide:           { type: 'integer' },
          },
        },
      }],
      tool_choice: { type: 'tool', name: 'emit_evaluation' },
      messages: [{
        role: 'user',
        content: `fixture_id: ${fixtureId}\n\n<slides>${JSON.stringify(slides, null, 2)}</slides>\n\n<url_inputs>${JSON.stringify(urlInputs)}</url_inputs>`,
      }],
    }),
  });

  if (!res.ok) {
    console.warn(`  Judge API error for ${fixtureId}: ${await res.text()}`);
    return { error: 'judge_failed' };
  }

  const data = await res.json();
  const toolUse = data.content?.find((b: { type: string }) => b.type === 'tool_use');
  return toolUse?.input ?? { error: 'no_tool_call' };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('🔑 Authenticating…');
  const jwt = await getJwt();
  console.log('✓ Authenticated\n');

  const fixtureFiles = readdirSync(FIXTURES_DIR)
    .filter(f => f.endsWith('.json'))
    .sort();

  const results: Record<string, unknown>[] = [];

  for (const file of fixtureFiles) {
    const fixture = JSON.parse(readFileSync(join(FIXTURES_DIR, file), 'utf8'));
    console.log(`▶ ${fixture.id} (${fixture.type})`);

    let slides: Slide[] = [];
    let error: string | null = null;
    let engineUsed: string | null = null;
    const startMs = Date.now();

    try {
      if (fixture.type === 'generate-slides') {
        slides = await callGenerateSlides(fixture.call.prompt, fixture.call.accent, jwt);

      } else if (fixture.type === 'generate-section') {
        const r = await callGenerateSection(fixture.setup, jwt);
        slides = r.slides;
        engineUsed = r.engine_used;

      } else if (fixture.type === 'generate-section-batch') {
        // Run each section sequentially and concatenate slides
        for (const sectionSetup of fixture.sections) {
          const r = await callGenerateSection(sectionSetup, jwt);
          slides.push(...r.slides);
          // Mark as fallback if any section fell back
          if (r.engine_used === 'v1_fallback') engineUsed = 'v1_fallback';
          else if (engineUsed === null) engineUsed = r.engine_used;
        }
      }
    } catch (e) {
      error = String(e);
      console.error(`  ✗ Error: ${error}`);
    }

    const latencyMs = Date.now() - startMs;
    const urlInputs: string[] = fixture.rubric?.url_inputs?.flatMap((key: string) =>
      fixture.setup?.inputs?.[key] ? [fixture.setup.inputs[key]] :
      fixture.sections?.flatMap((s: { inputs: Record<string, string> }) => s.inputs?.[key] ? [s.inputs[key]] : []) ?? []
    ) ?? [];

    const isSectionFill = fixture.type !== 'generate-slides';
    const tier1 = error ? null : scoreTier1(slides, urlInputs, isSectionFill);

    console.log(`  slides: ${slides.length}  latency: ${latencyMs}ms`);
    if (tier1) {
      const icon = tier1.pass ? '✓' : '✗';
      console.log(`  tier1: ${icon} schema=${tier1.schemaValidity.score} anti=${tier1.antiPatterns.hitCount} diversity=${tier1.structuralDiversity.score} length=${tier1.lengthSanity.pass}`);
    }

    const v2Failure = engineUsed !== null && engineUsed !== 'v2';
    if (v2Failure) console.warn(`  ⚠ engine_used=${engineUsed} — excluded from tier2 stats`);

    const result: Record<string, unknown> = {
      fixture_id: fixture.id,
      type: fixture.type,
      error,
      slide_count: slides.length,
      latency_ms: latencyMs,
      engine_used: engineUsed,
      v2_failure: v2Failure || undefined,
      tier1,
    };

    if (RUN_JUDGE && slides.length > 0 && !v2Failure) {
      console.log('  Running judge…');
      result.tier2 = await runJudge(fixture.id, slides, urlInputs);
      const t2 = result.tier2 as Record<string, number>;
      console.log(`  tier2: coherence=${t2.narrative_coherence} specificity=${t2.specificity} consistency=${t2.internal_consistency} citation=${t2.citation_grounding}`);
    }

    results.push(result);
    console.log();
  }

  // ---------------------------------------------------------------------------
  // Aggregate summary
  // ---------------------------------------------------------------------------
  const passing = results.filter(r => (r.tier1 as { pass: boolean } | null)?.pass).length;
  const total   = results.filter(r => !r.error).length;

  const summary: Record<string, unknown> = {
    run_date: new Date().toISOString(),
    branch: 'quality/phase-a-evals',
    total_fixtures: results.length,
    executed: total,
    tier1_pass: passing,
    tier1_fail: total - passing,
    mean_latency_ms: Math.round(results.reduce((s, r) => s + (r.latency_ms as number), 0) / results.length),
  };

  if (RUN_JUDGE) {
    // Exclude V1-fallback results — they inflate/deflate V2 stats dishonestly
    const judged = results.filter(r => r.tier2 && !(r.tier2 as { error?: string }).error && !r.v2_failure);
    const dims = ['narrative_coherence', 'specificity', 'internal_consistency', 'citation_grounding'];
    const means: Record<string, number> = {};
    for (const dim of dims) {
      const vals = judged.map(r => (r.tier2 as Record<string, number>)[dim]).filter(v => v != null);
      means[dim] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
    }
    summary.tier2_means = means;
  }

  console.log('📊 Summary');
  console.log(JSON.stringify(summary, null, 2));

  const output = { summary, results };
  writeFileSync(RESULTS_PATH, JSON.stringify(output, null, 2));
  console.log(`\n✓ Results written to ${RESULTS_PATH}`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
