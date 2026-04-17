// supabase/functions/generate-slides/index.ts
// Phase D+E rewrite — gated behind LLM_V2=true
// Deploy: npx supabase functions deploy generate-slides
// Budget: Step1 ~5s (Haiku outline), Step2 ~40–70s (Sonnet deck), Phase E critique ~10s — total < 90s
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const LLM_V2      = Deno.env.get('LLM_V2') === 'true';
const LLM_REFINE  = Deno.env.get('LLM_REFINE') !== 'false'; // default true; set to 'false' to disable Phase E

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------
function toSlug(title: string): string {
  const base = title.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `ai-${base}-${suffix}`;
}

type Slide = { type: string; data: unknown };

// ---------------------------------------------------------------------------
// Slide type reference (used in all prompts)
// ---------------------------------------------------------------------------
const SLIDE_TYPES_DOC = `
Available slide types and required data schemas:

"title"                 → { "heading": string, "subtitle"?: string }
"section-divider-color" → { "heading": string }
"section-divider-dark"  → { "heading": string, "subheading"?: string }
"what-why"              → { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "what": string, "why": string[] }
"results"               → { "heading": string, "subheading"?: string, "control": { "label": string, "value": string, "metric": string }, "treatment": { "label": string, "value": string, "metric": string, "delta": string, "outcome": "win"|"fail" }, "confidence"?: string }
"metric-grid"           → { "heading": string, "outcome": "win"|"fail", "metrics": [{ "label": string, "control": string, "treatment": string, "delta": string }] }
"feature-intro"         → { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "description": string }
"feature-flow"          → { "heading": string, "steps": [{ "title": string, "description": string }] }
"before-after"          → { "heading": string, "before": { "label": string, "items": string[] }, "after": { "label": string, "items": string[] } }
"okr"                   → { "heading": string, "items": [{ "title": string, "value": number (0–100), "status": "on-track"|"at-risk"|"behind" }] }
"chart"                 → { "heading": string, "subheading"?: string, "chart_type": "bar", "data": [{ "label": string, "value": number, "highlight"?: boolean }] }
"plans"                 → { "heading": string, "items": [{ "title": string, "description": string, "status": "planned"|"in-progress" }] }
"team-grid"             → { "heading": string, "members": [{ "name": string, "role": string, "emoji": "" }] }  // emoji MUST be empty string — never populate with actual emoji characters
"closing"               → { "heading"?: string, "subheading"?: string }
"limits"                → { "heading": string, "tag"?: string, "tag_color"?: "lime"|"pink"|"blue"|"violet"|"coral", "tiers": [{ "label": string, "value": string, "highlighted"?: boolean }], "offer"?: { "label": string, "text": string } }
`.trim();

const ANTI_PATTERNS_BLOCK = `
<anti_patterns>
BANNED WORDS: Elevate, Seamless, Unleash, Next-Gen, Game-changer, Innovative, Revolutionary, Synergy, Leverage, Empower, Cutting-edge, State-of-the-art, Best-in-class
BANNED NAMES: John Doe, Jane Doe, Acme Corp, Lorem ipsum, Company Name
ROUND FAKE NUMBERS: Do not invent 1000, 5000, 10000, 100%, 99.99%, $100.00 — use specific numbers from inputs
EMOJIS: No emojis in slide data fields
EXCLAMATION MARKS: No exclamation marks in headings, descriptions, or labels
</anti_patterns>
`.trim();

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------
const EMIT_OUTLINE_TOOL = {
  name: 'emit_outline',
  description: 'Return a structured outline for the presentation deck.',
  input_schema: {
    type: 'object',
    required: ['title', 'tagline', 'audience', 'narrative_arc', 'key_points', 'slide_count_target'],
    properties: {
      title:             { type: 'string', description: 'Short punchy deck title (≤ 60 chars)' },
      tagline:           { type: 'string', description: 'One-line subtitle (≤ 100 chars)' },
      audience:          { type: 'string', description: 'Who is this presentation for?' },
      narrative_arc:     { type: 'string', description: '2–3 sentences: what story does this deck tell, beginning → middle → end?' },
      key_points:        { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 8, description: 'Main content points to cover' },
      slide_count_target:{ type: 'integer', minimum: 6, maximum: 12, description: 'How many slides to generate' },
      tone:              { type: 'string', enum: ['executive', 'technical', 'team-internal', 'investor'], description: 'Presentation register' },
    },
  },
};

const EMIT_DECK_TOOL = {
  name: 'emit_deck',
  description: 'Emit the complete presentation deck: title metadata + all slides.',
  input_schema: {
    type: 'object',
    required: ['title', 'tagline', 'slides'],
    properties: {
      title:   { type: 'string' },
      tagline: { type: 'string' },
      slides: {
        type: 'array',
        minItems: 6,
        maxItems: 12,
        items: {
          type: 'object',
          required: ['type', 'data'],
          properties: {
            type: {
              type: 'string',
              enum: [
                'title', 'section-divider-color', 'section-divider-dark',
                'what-why', 'results', 'metric-grid', 'feature-intro',
                'feature-flow', 'before-after', 'okr', 'chart', 'plans',
                'team-grid', 'closing', 'limits',
              ],
            },
            data: { type: 'object' },
          },
        },
      },
    },
  },
};

const EMIT_CRITIQUE_TOOL = {
  name: 'emit_critique',
  description: 'List all anti-pattern violations found in the deck.',
  input_schema: {
    type: 'object',
    required: ['violations'],
    properties: {
      violations: {
        type: 'array',
        items: {
          type: 'object',
          required: ['slide_index', 'field_path', 'issue', 'suggested_fix'],
          properties: {
            slide_index:    { type: 'integer' },
            field_path:     { type: 'string', description: 'e.g. "data.heading"' },
            issue:          { type: 'string', description: 'What the violation is' },
            suggested_fix:  { type: 'string', description: 'Concrete replacement text' },
          },
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// V2 system prompt (cached)
// ---------------------------------------------------------------------------
const V2_DECK_SYSTEM_PROMPT = `You are an expert presentation designer for a product team. You generate complete, polished slide decks from structured outlines.

The deck will be rendered in a premium dark-mode slide viewer. Every slide will be seen by product leadership and investors — the quality bar is high.

${SLIDE_TYPES_DOC}

${ANTI_PATTERNS_BLOCK}

GENERATION RULES:
- Always start with "title" slide, always end with "closing" slide
- 6–12 slides total
- Use specific, realistic data — no invented round numbers, no placeholder names
- Choose slide types that best represent each content point from the outline
- Consistent tone throughout — match the register specified in <deck_outline>
- Heading max 80 characters. Description fields max 300 characters.
- Before emitting the tool call, internally verify: no repeated headings, no repeated metrics, consistent tone throughout

You MUST respond by calling the emit_deck tool. Do not write any text outside the tool call.`;

// ---------------------------------------------------------------------------
// V1 system prompt (original — kept for LLM_V2=false path)
// ---------------------------------------------------------------------------
const V1_SYSTEM_PROMPT = `You are a presentation designer. Generate a professional presentation deck as JSON.

Return ONLY valid JSON — no markdown fences, no explanation, just the JSON object.

Schema:
{
  "title": "Deck title (short, punchy)",
  "tagline": "One-line subtitle",
  "slides": [
    { "type": "<slide_type>", "data": { ... } }
  ]
}

${SLIDE_TYPES_DOC}

Rules:
- Always start with "title", always end with "closing"
- 6–12 slides total
- Use specific, realistic data — no "Lorem ipsum" or placeholder text
- Choose accent colors that fit the content mood
- Make it coherent and professional`;

// ---------------------------------------------------------------------------
// Step 1 — Haiku outline expansion
// ---------------------------------------------------------------------------
async function expandToOutline(prompt: string, anthropicKey: string): Promise<Record<string, unknown>> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: `You expand short presentation prompts into structured outlines. Identify: target audience, 3–8 key content points, narrative arc (beginning → middle → end), appropriate register (executive/technical/team-internal/investor), and ideal slide count (6–12).

You MUST call the emit_outline tool. Do not write any text outside the tool call.`,
      tools: [EMIT_OUTLINE_TOOL],
      tool_choice: { type: 'tool', name: 'emit_outline' },
      messages: [{ role: 'user', content: `Expand this presentation prompt into a structured outline:\n\n"${prompt}"` }],
    }),
  });

  if (!res.ok) throw new Error(`Step 1 (outline) failed: ${await res.text()}`);
  const data = await res.json();
  const toolUse = data.content?.find((b: { type: string }) => b.type === 'tool_use');
  if (!toolUse) throw new Error('Step 1: outline tool not called');
  return toolUse.input as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Step 2 — Sonnet deck generation from outline
// ---------------------------------------------------------------------------
async function generateDeck(
  outline: Record<string, unknown>,
  accent: string,
  anthropicKey: string,
): Promise<{ title: string; tagline: string; slides: Slide[] }> {
  const outlineText = `<deck_outline>
Title: ${outline.title}
Tagline: ${outline.tagline}
Audience: ${outline.audience}
Tone: ${outline.tone ?? 'team-internal'}
Narrative arc: ${outline.narrative_arc}
Key points to cover:
${((outline.key_points ?? []) as string[]).map((p, i) => `  ${i + 1}. ${p}`).join('\n')}
Target slide count: ${outline.slide_count_target}
Accent color family: ${accent}
</deck_outline>

<constraints>
- This deck is based on the outline above. Do not second-guess the outline's structure.
- Use the tone specified: ${outline.tone ?? 'team-internal'}.
- Match all anti-pattern rules in <anti_patterns>.
- Respond only by calling the emit_deck tool.
</constraints>`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 8192,
      temperature: 1.0,
      thinking: { type: 'enabled', budget_tokens: 4000 },
      system: [
        {
          type: 'text',
          text: V2_DECK_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      tools: [EMIT_DECK_TOOL],
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: outlineText }],
    }),
  });

  if (!res.ok) throw new Error(`Step 2 (deck) failed: ${await res.text()}`);
  const data = await res.json();
  const toolUse = data.content?.find((b: { type: string }) => b.type === 'tool_use');

  if (!toolUse) {
    // Retry without thinking, tool_choice:any
    console.warn('[V2 deck] Model skipped tool — retrying with tool_choice:any, no thinking');
    const retry = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'prompt-caching-2024-07-31',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 8192,
        temperature: 1.0,
        system: [{ type: 'text', text: V2_DECK_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
        tools: [EMIT_DECK_TOOL],
        tool_choice: { type: 'any' },
        messages: [{ role: 'user', content: outlineText }],
      }),
    });
    if (!retry.ok) throw new Error(`Step 2 retry failed: ${await retry.text()}`);
    const retryData = await retry.json();
    const retryTool = retryData.content?.find((b: { type: string }) => b.type === 'tool_use');
    if (!retryTool) throw new Error('Step 2: emit_deck tool not called after retry');
    return retryTool.input;
  }

  return toolUse.input;
}

// ---------------------------------------------------------------------------
// Phase E — critique pass (Haiku) + resolve pass (Sonnet)
// ---------------------------------------------------------------------------
async function critiqueAndResolve(
  deck: { title: string; tagline: string; slides: Slide[] },
  anthropicKey: string,
): Promise<{ title: string; tagline: string; slides: Slide[] }> {
  if (!LLM_REFINE || deck.slides.length <= 6) return deck;

  // Step E1: Haiku critique
  const critiqueRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: `You are a presentation quality checker. Review the deck for anti-pattern violations only.

${ANTI_PATTERNS_BLOCK}

Call emit_critique with a list of violations. If there are none, return an empty violations array. Be concise — one entry per violation.
You MUST call the emit_critique tool.`,
      tools: [EMIT_CRITIQUE_TOOL],
      tool_choice: { type: 'tool', name: 'emit_critique' },
      messages: [{
        role: 'user',
        content: `Review this deck for anti-pattern violations:\n\n${JSON.stringify(deck.slides, null, 2)}`,
      }],
    }),
  });

  if (!critiqueRes.ok) {
    console.warn('[Phase E] Critique call failed — skipping resolve');
    return deck;
  }

  const critiqueData = await critiqueRes.json();
  const critiqueTool = critiqueData.content?.find((b: { type: string }) => b.type === 'tool_use');
  const violations = (critiqueTool?.input?.violations ?? []) as Array<{
    slide_index: number; field_path: string; issue: string; suggested_fix: string;
  }>;

  console.log(`[Phase E] Critique found ${violations.length} violation(s)`);
  if (violations.length === 0) return deck;

  // Step E2: Sonnet resolve (cached system prompt already warm)
  const resolveRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 8192,
      temperature: 1.0,
      system: [
        {
          type: 'text',
          text: V2_DECK_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      tools: [EMIT_DECK_TOOL],
      tool_choice: { type: 'any' },
      messages: [{
        role: 'user',
        content: `The deck below has anti-pattern violations that must be fixed. Apply the suggested fixes and emit the corrected deck via emit_deck.

<original_deck>${JSON.stringify(deck, null, 2)}</original_deck>

<violations>
${violations.map(v => `- Slide ${v.slide_index} / ${v.field_path}: ${v.issue}\n  Fix: ${v.suggested_fix}`).join('\n')}
</violations>

Fix exactly these violations. Do not change anything else. Call emit_deck with the corrected deck.`,
      }],
    }),
  });

  if (!resolveRes.ok) {
    console.warn('[Phase E] Resolve call failed — returning original deck');
    return deck;
  }

  const resolveData = await resolveRes.json();
  const resolveTool = resolveData.content?.find((b: { type: string }) => b.type === 'tool_use');
  if (!resolveTool?.input) {
    console.warn('[Phase E] Resolve did not call emit_deck — returning original deck');
    return deck;
  }

  console.log('[Phase E] Violations resolved');
  return resolveTool.input;
}

// ---------------------------------------------------------------------------
// V1 path (original — JSON regex)
// ---------------------------------------------------------------------------
async function generateV1(
  prompt: string,
  anthropicKey: string,
): Promise<{ title: string; tagline: string; slides: Slide[] }> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: V1_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `Generate a presentation deck about: ${prompt}` }],
    }),
  });

  if (!res.ok) throw new Error(`V1 API error ${res.status}: ${await res.text()}`);

  const aiData = await res.json();
  const rawText: string = aiData.content?.[0]?.text || '';

  let deck: { title: string; tagline: string; slides: Slide[] };
  try {
    deck = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Could not parse AI response as JSON');
    deck = JSON.parse(match[0]);
  }

  return deck;
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: { user }, error: authErr } = await supabase.auth.getUser(jwt);
  if (authErr || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { prompt?: string; project_id?: string; accent?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { prompt, project_id, accent = 'coral' } = body;

  if (!prompt || !project_id) {
    return new Response(JSON.stringify({ error: 'prompt and project_id are required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify project membership
  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', project_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) {
    return new Response(JSON.stringify({ error: 'Not a member of this project' }), {
      status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let deck: { title: string; tagline: string; slides: Slide[] };

  try {
    if (LLM_V2) {
      // -----------------------------------------------------------------------
      // V2 path: Step 1 (Haiku outline) → Step 2 (Sonnet deck) → Phase E (critique/resolve)
      // -----------------------------------------------------------------------
      const outline = await expandToOutline(prompt, anthropicKey);
      deck = await generateDeck(outline, accent, anthropicKey);
      deck = await critiqueAndResolve(deck, anthropicKey);
    } else {
      // -----------------------------------------------------------------------
      // V1 path: original Haiku + JSON regex
      // -----------------------------------------------------------------------
      deck = await generateV1(prompt, anthropicKey);
    }
  } catch (err) {
    console.error('[generate-slides] error:', err);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!deck.slides?.length) {
    return new Response(JSON.stringify({ error: 'AI returned no slides' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const slug = toSlug(deck.title || 'generated-deck');

  // Insert deck row
  const { data: deckRow, error: deckErr } = await supabase
    .from('decks')
    .insert({
      slug,
      title: deck.title || 'Generated Deck',
      tagline: deck.tagline || '',
      accent,
      project_id,
      owner_id: user.id,
      status: 'draft',
      date: new Date().toISOString().slice(0, 10),
    })
    .select('id')
    .single();

  if (deckErr || !deckRow) {
    console.error('Deck insert error:', deckErr);
    return new Response(JSON.stringify({ error: deckErr?.message || 'Failed to create deck' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Insert slides
  const slideRows = deck.slides.map((s, i) => ({
    deck_id: deckRow.id,
    position: i,
    slide_type: s.type,
    data: s.data,
    created_by: user.id,
  }));

  const { error: slidesErr } = await supabase.from('slides').insert(slideRows);

  if (slidesErr) {
    console.error('Slides insert error:', slidesErr);
    await supabase.from('decks').delete().eq('id', deckRow.id);
    return new Response(JSON.stringify({ error: slidesErr.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ deck_id: deckRow.id, slug, slide_count: slideRows.length, v2: LLM_V2 }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
