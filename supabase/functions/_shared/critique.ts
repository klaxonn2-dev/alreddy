/**
 * Phase E — critique + resolve pass.
 * Shared by generate-section and generate-slides edge functions.
 *
 * Works on a flat Slide[] (no deck title/tagline).
 * Callers decide when to invoke (based on tier1 pass/fail or slide count).
 */

// deno-lint-ignore no-explicit-any
export type Slide = Record<string, any>;

export const ANTI_PATTERNS_BLOCK = `
<anti_patterns>
BANNED WORDS: Elevate, Seamless, Unleash, Next-Gen, Game-changer, Innovative, Revolutionary, Synergy, Leverage, Empower, Cutting-edge, State-of-the-art, Best-in-class
BANNED NAMES: John Doe, Jane Doe, Acme Corp, Lorem ipsum, Company Name
ROUND FAKE NUMBERS: Do not invent 1000, 5000, 10000, 100%, 99.99%, $100.00 — use specific numbers from inputs
EMOJIS: No emojis in slide data fields
EXCLAMATION MARKS: No exclamation marks in headings, descriptions, or labels
</anti_patterns>
`.trim();

const EMIT_CRITIQUE_TOOL = {
  name: 'emit_critique',
  description: 'List all anti-pattern violations found in the slides.',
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
            slide_index:   { type: 'integer' },
            field_path:    { type: 'string', description: 'e.g. "data.heading"' },
            issue:         { type: 'string', description: 'What the violation is' },
            suggested_fix: { type: 'string', description: 'Concrete replacement text' },
          },
        },
      },
    },
  },
};

const EMIT_RESOLVE_TOOL = {
  name: 'emit_resolve',
  description: 'Emit the corrected slides after applying violation fixes.',
  input_schema: {
    type: 'object',
    required: ['slides'],
    properties: {
      slides: {
        type: 'array',
        items: {
          type: 'object',
          required: ['type', 'data'],
          properties: {
            type: { type: 'string' },
            data: { type: 'object' },
          },
        },
      },
    },
  },
};

/**
 * Run Phase E critique (Haiku) + resolve (Sonnet) on a slide array.
 *
 * @param slides   Slides to check and fix.
 * @param context  anthropicKey required; sectionTitle/styleContract are optional context hints.
 * @returns        Fixed slides (original returned if critique finds no violations or any call fails).
 */
export async function critiqueAndResolve(
  slides: Slide[],
  context: {
    anthropicKey: string;
    sectionTitle?: string;
    styleContract?: string | null;
  },
): Promise<Slide[]> {
  const { anthropicKey } = context;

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
      system: `You are a presentation quality checker. Review the slides for anti-pattern violations only.

${ANTI_PATTERNS_BLOCK}

Call emit_critique with a list of violations. If there are none, return an empty violations array. Be concise — one entry per violation.
You MUST call the emit_critique tool.`,
      tools: [EMIT_CRITIQUE_TOOL],
      tool_choice: { type: 'tool', name: 'emit_critique' },
      messages: [{
        role: 'user',
        content: `Review these slides for anti-pattern violations:\n\n${JSON.stringify(slides, null, 2)}`,
      }],
    }),
  });

  if (!critiqueRes.ok) {
    console.warn('[Phase E] Critique call failed — skipping resolve');
    return slides;
  }

  const critiqueData = await critiqueRes.json();
  const critiqueTool = critiqueData.content?.find((b: { type: string }) => b.type === 'tool_use');
  const violations = (critiqueTool?.input?.violations ?? []) as Array<{
    slide_index: number; field_path: string; issue: string; suggested_fix: string;
  }>;

  console.log(`[Phase E] Critique found ${violations.length} violation(s)`);
  if (violations.length === 0) return slides;

  // Step E2: Sonnet resolve
  const resolveSystem = `You are a presentation slide quality fixer.

${ANTI_PATTERNS_BLOCK}

Apply only the specific violations listed. Do not change any other content.
You MUST respond by calling the emit_resolve tool.`;

  const resolveRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 8192,
      temperature: 1.0,
      system: resolveSystem,
      tools: [EMIT_RESOLVE_TOOL],
      tool_choice: { type: 'tool', name: 'emit_resolve' },
      messages: [{
        role: 'user',
        content: `Fix the anti-pattern violations in these slides and emit the corrected version via emit_resolve.

<original_slides>${JSON.stringify(slides, null, 2)}</original_slides>

<violations>
${violations.map(v => `- Slide ${v.slide_index} / ${v.field_path}: ${v.issue}\n  Fix: ${v.suggested_fix}`).join('\n')}
</violations>

Fix exactly these violations. Do not change anything else.`,
      }],
    }),
  });

  if (!resolveRes.ok) {
    console.warn('[Phase E] Resolve call failed — returning original slides');
    return slides;
  }

  const resolveData = await resolveRes.json();
  const resolveTool = resolveData.content?.find((b: { type: string }) => b.type === 'tool_use');
  if (!resolveTool?.input?.slides) {
    console.warn('[Phase E] Resolve did not call emit_resolve — returning original slides');
    return slides;
  }

  console.log('[Phase E] Violations resolved');
  return resolveTool.input.slides;
}
