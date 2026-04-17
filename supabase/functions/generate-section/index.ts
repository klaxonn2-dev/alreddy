// supabase/functions/generate-section/index.ts
// Phase B rewrite — quality improvements gated behind LLM_V2=true
// Deploy: npx supabase functions deploy generate-section --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const LLM_V2 = Deno.env.get('LLM_V2') === 'true';

// ---------------------------------------------------------------------------
// Phase C: cross-section style contract cache (5-minute TTL)
// Deno persists module-level state across warm invocations.
// ---------------------------------------------------------------------------
type StyleCacheEntry = { contract: string; expiresAt: number };
const styleContractCache = new Map<string, StyleCacheEntry>();
const STYLE_CACHE_TTL_MS = 5 * 60 * 1000;

// Slide type schemas (used in system prompt + tool definition)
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

// ---------------------------------------------------------------------------
// Anti-patterns (from DESIGN.md §8) injected into system prompt
// ---------------------------------------------------------------------------
const ANTI_PATTERNS_BLOCK = `
<anti_patterns>
The following MUST NOT appear in any field of any slide. Before emitting the tool call, re-read your output and fix any violation:

BANNED WORDS: Elevate, Seamless, Unleash, Next-Gen, Game-changer, Innovative, Revolutionary, Synergy, Leverage, Empower, Cutting-edge, State-of-the-art, Best-in-class
BANNED NAMES: John Doe, Jane Doe, Acme Corp, Lorem ipsum, Company Name, User Name, Your Name
ROUND FAKE NUMBERS: Do not invent round numbers like 1000, 5000, 10000, 100%, 99.99%, $100.00 — use specific numbers from inputs or omit
EMOJIS: No emojis anywhere in slide data fields
EXCLAMATION MARKS: No exclamation marks in any heading, description, or label
"Oops!"-style errors: Never write cute error messages; be direct if data is missing
</anti_patterns>
`.trim();

// ---------------------------------------------------------------------------
// Few-shot examples (hand-crafted, the single biggest quality lever)
// ---------------------------------------------------------------------------
const FEW_SHOT_EXAMPLES = `
<examples>

<example id="1" description="Static section: team introduction — voice, specificity, no placeholder names">
<input>
<section_goal>Create a professional introduction for this team: who they are, what they own, what they're proud of.</section_goal>
<team_context>{"name":"Growth","accent":"lime"}</team_context>
<inputs>
  <field key="team_name" type="text" label="Team name">Growth</field>
  <field key="focus" type="text" label="What the team owns">Acquisition, onboarding funnel, and monetisation experiments</field>
  <field key="members" type="text" label="Team members">Oksana Bondar — Product Lead, Dmytro Koval — Growth Engineer, Yulia Marchenko — Data Analyst</field>
  <field key="highlight" type="text" label="Key achievement this quarter">Reduced D1 drop-off from 41% to 27% after launching new onboarding checklist in March</field>
</inputs>
</input>
<output_slides>
[
  { "type": "section-divider-dark", "data": { "heading": "Growth", "subheading": "Acquisition · Onboarding · Monetisation" } },
  { "type": "team-grid", "data": {
      "heading": "The team",
      "members": [
        { "name": "Oksana Bondar",    "role": "Product Lead",     "emoji": "" },
        { "name": "Dmytro Koval",     "role": "Growth Engineer",  "emoji": "" },
        { "name": "Yulia Marchenko",  "role": "Data Analyst",     "emoji": "" }
      ]
    }
  },
  { "type": "feature-intro", "data": {
      "tag": "Q2 highlight", "tag_color": "lime",
      "heading": "D1 drop-off: 41% → 27%",
      "description": "Launched a contextual onboarding checklist in March. New users now complete their first meaningful action within the session — not the next day."
    }
  }
]
</output_slides>
</example>

<example id="2" description="Dynamic section with chart — specific non-round numbers, data from inputs">
<input>
<section_goal>Show retention improvement trend over 6 months. Use a chart slide with real values.</section_goal>
<team_context>{"name":"Retention","accent":"violet"}</team_context>
<inputs>
  <field key="metric" type="text" label="Metric tracked">D7 retention</field>
  <field key="monthly_data" type="text" label="Monthly values (month: value)">Nov: 24.1%, Dec: 24.8%, Jan: 26.3%, Feb: 28.7%, Mar: 31.4%, Apr: 32.1%</field>
  <field key="driver" type="text" label="What drove the improvement">Re-engagement push notification personalisation (launched Jan)</field>
</inputs>
</input>
<output_slides>
[
  { "type": "section-divider-color", "data": { "heading": "Retention" } },
  { "type": "chart", "data": {
      "heading": "D7 retention — 6-month trend",
      "subheading": "Push personalisation shipped in January",
      "chart_type": "bar",
      "data": [
        { "label": "Nov", "value": 24.1 },
        { "label": "Dec", "value": 24.8 },
        { "label": "Jan", "value": 26.3 },
        { "label": "Feb", "value": 28.7 },
        { "label": "Mar", "value": 31.4, "highlight": false },
        { "label": "Apr", "value": 32.1, "highlight": true }
      ]
    }
  },
  { "type": "what-why", "data": {
      "tag": "Driver", "tag_color": "violet",
      "heading": "Re-engagement push personalisation",
      "what": "ML model schedules push notifications based on each user's activity pattern instead of a fixed 18:00 broadcast.",
      "why": ["Users receive messages at the moment they are most likely to be active", "CTR on push increased from 12.3% to 15.1%", "+7.8 pp improvement in D7 over 6 months"]
    }
  }
]
</output_slides>
</example>

<example id="3" description="Dynamic section with URL input — citation-grounded, not invented">
<input>
<section_goal>Present this feature with context from the linked spec. Use feature-intro and feature-flow.</section_goal>
<team_context>{"name":"Matching","accent":"sky"}</team_context>
<inputs>
  <field key="feature_name" type="text" label="Feature name">Personality Radar</field>
  <field key="one_liner" type="text" label="What it does">Shows a visual profile of how you come across to others based on your activity pattern</field>
  <field key="spec_url" type="url" label="Spec URL">https://en.wikipedia.org/wiki/Big_Five_personality_traits</field>
  <fetched_content url="https://en.wikipedia.org/wiki/Big_Five_personality_traits" status="ok">The Big Five personality traits are openness, conscientiousness, extraversion, agreeableness, and neuroticism. They represent broad dimensions of human personality used in psychological research and assessments. Extraversion correlates with social engagement frequency.</fetched_content>
  <field key="user_steps" type="text" label="User steps">1. User completes 7-day activity. 2. Radar chart unlocks. 3. Matches see radar before swiping. 4. User can opt out.</field>
  <field key="launch_date" type="text" label="Launch date">2026-05-12</field>
</inputs>
</input>
<output_slides>
[
  { "type": "section-divider-color", "data": { "heading": "Personality Radar" } },
  { "type": "feature-intro", "data": {
      "tag": "Shipping 12 May 2026", "tag_color": "sky",
      "heading": "A visual profile of how you come across",
      "description": "After 7 days of activity, users unlock a radar chart showing their personality signal across dimensions like social engagement and responsiveness — grounded in Big Five research. Matches see this before swiping."
    }
  },
  { "type": "feature-flow", "data": {
      "heading": "How it works",
      "steps": [
        { "title": "7-day activity period",     "description": "App observes interaction patterns — message rate, response time, session frequency." },
        { "title": "Radar chart unlocks",        "description": "Profile gets a visual personality signal. No survey, no self-report." },
        { "title": "Visible to matches",         "description": "Before swiping, potential matches see your radar alongside your photos." },
        { "title": "Always opt-out available",   "description": "Users can hide the radar from their profile at any time in settings." }
      ]
    }
  }
]
</output_slides>
</example>

</examples>
`.trim();

// ---------------------------------------------------------------------------
// V2 system prompt (cached)
// ---------------------------------------------------------------------------
const V2_SYSTEM_PROMPT = `You are a presentation slide generator for a product team section of a larger company presentation.

Your output will be rendered in a polished product-team slide viewer. The quality bar is: a senior designer would approve these slides without editing.

${SLIDE_TYPES_DOC}

${ANTI_PATTERNS_BLOCK}

${FEW_SHOT_EXAMPLES}

GENERATION RULES:
- Generate 2–6 slides that best represent the content provided
- Always start with a section-divider slide to introduce the team or topic
- Use specific data from the inputs — never invent numbers, names, or facts not present in inputs
- If a field was not provided or is empty, do not guess at its content; omit that aspect or note it is pending
- Heading max 80 characters. Description/body fields max 300 characters.
- Match the voice of the examples above: direct, specific, professional — no marketing language

You MUST respond by calling the emit_slides tool. Do not write any text outside the tool call.`;

// ---------------------------------------------------------------------------
// V1 system prompt (original — used when LLM_V2=false)
// ---------------------------------------------------------------------------
const V1_SYSTEM_PROMPT_BASE = `You are a presentation slide generator for a team section of a larger presentation.

{{AI_PROMPT}}

${SLIDE_TYPES_DOC}

Rules:
- Return ONLY a valid JSON array of slide objects — no markdown fences, no explanation
- Schema: [ { "type": "<slide_type>", "data": { ... } } ]
- Generate 2–6 slides that best represent the content provided
- Use specific data from the inputs — no placeholder text
- Start with a section-divider slide to introduce the team`;

// ---------------------------------------------------------------------------
// emit_slides tool definition
// ---------------------------------------------------------------------------
const EMIT_SLIDES_TOOL = {
  name: 'emit_slides',
  description: 'Emit the final array of presentation slides for this section.',
  input_schema: {
    type: 'object',
    required: ['slides'],
    properties: {
      slides: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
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

// ---------------------------------------------------------------------------
// SSRF-safe URL fetch
// ---------------------------------------------------------------------------
const PRIVATE_IP_PATTERNS = [
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^127\.\d+\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^::1$/,
  /^fe80:/i,
  /^fc00:/i,
  /^fd[0-9a-f]{2}:/i,
];

const CLOUD_METADATA_IPS = new Set([
  '169.254.169.254', // AWS/GCP/Azure metadata
  '100.100.100.200', // Alibaba Cloud metadata
]);

function isPrivateOrMetadataHost(hostname: string): boolean {
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) return true;
  if (CLOUD_METADATA_IPS.has(hostname)) return true;
  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(hostname)) return true;
  }
  return false;
}

async function safeFetch(rawUrl: string): Promise<string | null> {
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { return null; }

  if (parsed.protocol !== 'https:') return null;
  if (isPrivateOrMetadataHost(parsed.hostname)) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);

  try {
    let response = await fetch(parsed.href, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'Hily-EvalBot/1.0' },
    });

    // Follow up to 2 redirects (fetch does this automatically; validate final URL)
    const finalUrl = response.url;
    try {
      const finalParsed = new URL(finalUrl);
      if (finalParsed.protocol !== 'https:' || isPrivateOrMetadataHost(finalParsed.hostname)) return null;
    } catch { return null; }

    const contentType = response.headers.get('content-type') ?? '';
    const allowed = ['text/html', 'text/plain', 'application/xhtml+xml', 'application/pdf'];
    if (!allowed.some(t => contentType.includes(t))) return null;

    // 200 KB cap
    const reader = response.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 200_000) { reader.cancel(); break; }
      chunks.push(value);
    }

    const raw = new TextDecoder().decode(
      chunks.reduce((acc, c) => { const out = new Uint8Array(acc.length + c.length); out.set(acc); out.set(c, acc.length); return out; }, new Uint8Array(0))
    );

    // Strip HTML tags for plain text extraction
    return raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s{3,}/g, ' ')
      .trim()
      .slice(0, 6000); // trim to ~6K chars for context efficiency

  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ---------------------------------------------------------------------------
// Phase C: build style contract from sibling section fills
// ---------------------------------------------------------------------------
async function getOrBuildStyleContract(templateId: string, currentFillId: string): Promise<string> {
  if (!templateId) return '';

  // Check cache
  const cached = styleContractCache.get(templateId);
  if (cached && cached.expiresAt > Date.now()) return cached.contract;

  // Query up to 3 ready sibling fills (different from current, ordered by fill order_index)
  const { data: siblings } = await supabase
    .from('section_fills')
    .select(`
      id, slides, order_index,
      template_sections!inner (
        order_index, template_id
      )
    `)
    .neq('id', currentFillId)
    .eq('status', 'ready')
    .eq('template_sections.template_id', templateId)
    .order('order_index', { ascending: true })
    .limit(3);

  if (!siblings?.length) return '';

  // Extract stylistic signals from sibling slides
  const allHeadings: string[] = [];
  const allDescriptions: string[] = [];
  const allTypes: string[] = [];
  const allTagColors: string[] = [];

  for (const sibling of siblings) {
    const slides = (sibling.slides ?? []) as Array<{ type: string; data: Record<string, unknown> }>;
    for (const slide of slides) {
      allTypes.push(slide.type);
      if (slide.data?.heading) allHeadings.push(slide.data.heading as string);
      if (slide.data?.description) allDescriptions.push(slide.data.description as string);
      if (slide.data?.subheading) allDescriptions.push(slide.data.subheading as string);
      if (slide.data?.tag_color) allTagColors.push(slide.data.tag_color as string);
    }
  }

  if (!allHeadings.length) return '';

  // Summarise tone from headings (length distribution, capitalisation, punctuation style)
  const avgHeadingLen = Math.round(allHeadings.reduce((s, h) => s + h.length, 0) / allHeadings.length);
  const hasSentenceCase = allHeadings.some(h => /[a-z]/.test(h));
  const toneDescriptor = avgHeadingLen <= 30 ? 'short punchy headings' : 'longer descriptive headings';
  const caseDescriptor = hasSentenceCase ? 'sentence case' : 'title case';

  // Most used tag color across siblings
  const colorCounts = allTagColors.reduce((acc, c) => ({ ...acc, [c]: (acc[c] ?? 0) + 1 }), {} as Record<string, number>);
  const dominantColor = Object.entries(colorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

  // Sample headings (up to 4) for the model to pattern-match on
  const sampleHeadings = allHeadings.slice(0, 4).map(h => `  - "${h}"`).join('\n');

  const contract = `Voice: ${toneDescriptor}, ${caseDescriptor}, professional direct language (no marketing superlatives).
${dominantColor ? `Dominant tag color used so far: ${dominantColor} — prefer to keep accent consistent unless the section type requires contrast.` : ''}
Heading style samples from other sections (match this rhythm):
${sampleHeadings}
Existing headings in this deck (do NOT repeat them): ${allHeadings.join(' | ')}`;

  styleContractCache.set(templateId, { contract, expiresAt: Date.now() + STYLE_CACHE_TTL_MS });
  return contract;
}

// ---------------------------------------------------------------------------
// V2: call Anthropic with thinking + tool use
// ---------------------------------------------------------------------------
type Slide = { type: string; data: unknown };

async function callV2(
  userMessageContent: string | unknown[],
  anthropicKey: string,
  useThinking = true,
): Promise<{ slides: Slide[]; inputTokens: number; outputTokens: number }> {
  const body: Record<string, unknown> = {
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    temperature: 1.0,
    system: [
      {
        type: 'text',
        text: V2_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [EMIT_SLIDES_TOOL],
    tool_choice: { type: 'auto' },
    messages: [{ role: 'user', content: userMessageContent }],
  };

  if (useThinking) {
    body.thinking = { type: 'enabled', budget_tokens: 4000 };
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const usage = data.usage ?? {};

  // Find tool use block
  const toolUse = data.content?.find((b: { type: string }) => b.type === 'tool_use');
  if (!toolUse) {
    // Model didn't call the tool — log and return empty
    console.error('[V2] Model did not call emit_slides. Content:', JSON.stringify(data.content));
    return { slides: [], inputTokens: usage.input_tokens ?? 0, outputTokens: usage.output_tokens ?? 0 };
  }

  const slides = (toolUse.input?.slides ?? []) as Slide[];
  return {
    slides,
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
  };
}

// ---------------------------------------------------------------------------
// V2: retry without thinking if model skips tool
// ---------------------------------------------------------------------------
async function callV2WithRetry(
  userMessageContent: string | unknown[],
  anthropicKey: string,
): Promise<Slide[]> {
  const { slides } = await callV2(userMessageContent, anthropicKey, true);

  if (slides.length > 0) return slides;

  console.warn('[V2] First attempt returned no slides — retrying with tool_choice:any, no thinking');

  // Retry: tool_choice: any (forces tool call), no thinking
  const body: Record<string, unknown> = {
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    temperature: 1.0,
    system: [
      {
        type: 'text',
        text: V2_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [EMIT_SLIDES_TOOL],
    tool_choice: { type: 'any' },
    messages: [{ role: 'user', content: userMessageContent }],
  };

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'prompt-caching-2024-07-31',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new Error(`Retry API error ${res.status}: ${await res.text()}`);

  const data = await res.json();
  const toolUse = data.content?.find((b: { type: string }) => b.type === 'tool_use');
  return (toolUse?.input?.slides ?? []) as Slide[];
}

// ---------------------------------------------------------------------------
// V1: original generation path (Haiku + JSON regex)
// ---------------------------------------------------------------------------
async function callV1(
  systemPrompt: string,
  userMessage: string,
  anthropicKey: string,
): Promise<Slide[]> {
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
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!res.ok) throw new Error(`V1 API error ${res.status}: ${await res.text()}`);

  const aiData = await res.json();
  const rawText: string = aiData.content?.[0]?.text || '';

  try {
    return JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('Could not parse AI response as JSON');
    return JSON.parse(match[0]);
  }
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

  let body: { section_fill_id?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { section_fill_id } = body;
  if (!section_fill_id) {
    return new Response(JSON.stringify({ error: 'section_fill_id is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Fetch fill + section + template in one join
  const { data: fill, error: fillErr } = await supabase
    .from('section_fills')
    .select(`
      id, inputs, team_name,
      template_sections!inner (
        ai_prompt, fields_definition,
        templates!inner (
          id, team_configs, project_id
        )
      )
    `)
    .eq('id', section_fill_id)
    .single();

  if (fillErr || !fill) {
    return new Response(JSON.stringify({ error: 'Section fill not found' }), {
      status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify project membership
  const projectId = (fill.template_sections as any).templates.project_id;
  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) {
    return new Response(JSON.stringify({ error: 'Not a member of this project' }), {
      status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const section = fill.template_sections as any;
  const teamConfigs: Array<{ name: string; accent: string; cover_url: string }> =
    section.templates.team_configs || [];
  const teamConfig = teamConfigs.find(tc => tc.name === fill.team_name) || { accent: 'coral' };
  const fieldsDefinition: Array<{ key: string; label: string; type: string; hint?: string }> =
    section.fields_definition || [];

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  await supabase.from('section_fills').update({ status: 'generating' }).eq('id', section_fill_id);

  let slides: Slide[] = [];

  try {
    if (LLM_V2) {
      // -----------------------------------------------------------------------
      // V2 path: Sonnet + thinking + tool use + XML user message + URL fetch
      // -----------------------------------------------------------------------

      // Phase C: fetch cross-section style contract + URL inputs in parallel
      const templateId: string = (fill.template_sections as any).templates.id ?? '';
      const urlFields = fieldsDefinition.filter(f => f.type === 'url');

      const [styleContract, urlFetchPairs] = await Promise.all([
        getOrBuildStyleContract(templateId, section_fill_id),
        Promise.all(urlFields.map(async (f) => {
          const val = (fill.inputs as Record<string, string>)[f.key];
          const content = val?.startsWith('https://') ? await safeFetch(val) : null;
          return [f.key, content] as [string, string | null];
        })),
      ]);

      const urlFetches = new Map<string, string | null>(urlFetchPairs);

      // Build XML user message
      const fieldNodes = fieldsDefinition.map((f) => {
        const val = (fill.inputs as Record<string, string>)[f.key] ?? '';
        const fieldTag = `  <field key="${f.key}" type="${f.type}" label="${f.label}">${val || '(not provided)'}</field>`;

        if (f.type === 'url' && val?.startsWith('https://')) {
          const fetched = urlFetches.get(f.key);
          const fetchedTag = fetched
            ? `  <fetched_content url="${val}" status="ok">${fetched.slice(0, 3000)}</fetched_content>`
            : `  <fetched_content url="${val}" status="fetch_failed">Unable to retrieve — flag this in output instead of inventing content</fetched_content>`;
          return `${fieldTag}\n${fetchedTag}`;
        }

        return fieldTag;
      }).join('\n');

      const priorStyleTag = styleContract
        ? `<prior_sections_style>\n${styleContract}\n</prior_sections_style>\n`
        : '';

      const userMessage = `<section_goal>${section.ai_prompt || 'Generate professional slides that clearly present this team\'s information.'}</section_goal>
<team_context>${JSON.stringify({ name: fill.team_name, accent: (teamConfig as any).accent })}</team_context>
${priorStyleTag}<inputs>
${fieldNodes}
</inputs>
<constraints>
Respond only by calling the emit_slides tool.
Honor all rules in <anti_patterns>.
Match the voice and specificity of <examples>.
${styleContract ? 'Match the voice and heading rhythm described in <prior_sections_style>.' : ''}
Generate 2–6 slides. Start with a section-divider.
</constraints>`;

      slides = await callV2WithRetry(userMessage, anthropicKey);

      // Fallback to V1 Haiku if V2 fails completely
      if (slides.length === 0) {
        console.warn('[V2] Both attempts returned no slides — falling back to V1 Haiku');
        const v1System = V1_SYSTEM_PROMPT_BASE.replace('{{AI_PROMPT}}', section.ai_prompt || '');
        const v1User = fieldsDefinition
          .map(f => `${f.label}: ${(fill.inputs as Record<string, string>)[f.key] || '(not provided)'}`)
          .join('\n');
        slides = await callV1(v1System, `Team: ${fill.team_name}\n\n${v1User}`, anthropicKey);
      }

    } else {
      // -----------------------------------------------------------------------
      // V1 path: original Haiku + plain text user message + JSON regex
      // -----------------------------------------------------------------------
      const v1System = V1_SYSTEM_PROMPT_BASE.replace('{{AI_PROMPT}}', section.ai_prompt || '');

      const inputLines = fieldsDefinition
        .map((f) => `${f.label}: ${(fill.inputs as Record<string, string>)[f.key] || '(not provided)'}`)
        .join('\n');

      const v1User = `Team: ${fill.team_name}
Accent color: ${(teamConfig as any).accent}

Content to turn into slides:
${inputLines}

Generate slides for this team section.`;

      slides = await callV1(v1System, v1User, anthropicKey);
    }

  } catch (err) {
    console.error('[generate-section] generation error:', err);
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!Array.isArray(slides) || slides.length === 0) {
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI returned no slides' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: updateErr } = await supabase
    .from('section_fills')
    .update({ slides, status: 'ready' })
    .eq('id', section_fill_id);

  if (updateErr) {
    return new Response(JSON.stringify({ error: updateErr.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ slide_count: slides.length, v2: LLM_V2 }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
