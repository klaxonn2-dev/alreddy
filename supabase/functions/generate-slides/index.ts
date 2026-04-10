import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

function toSlug(title: string): string {
  const base = title.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `ai-${base}-${suffix}`;
}

const SYSTEM_PROMPT = `You are a presentation designer. Generate a professional presentation deck as JSON.

Return ONLY valid JSON — no markdown fences, no explanation, just the JSON object.

Schema:
{
  "title": "Deck title (short, punchy)",
  "tagline": "One-line subtitle",
  "slides": [
    { "type": "<slide_type>", "data": { ... } }
  ]
}

Available slide types and data schemas:

"title" — Hero opening slide
  data: { "heading": string, "subtitle"?: string }

"section-divider-color" — Colored section break
  data: { "heading": string }

"section-divider-dark" — Dark section break with subheading
  data: { "heading": string, "subheading"?: string }

"what-why" — Problem/solution
  data: { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "what": string, "why": string[] }

"results" — A/B test outcome
  data: { "heading": string, "subheading"?: string, "control": { "label": string, "value": string, "metric": string }, "treatment": { "label": string, "value": string, "metric": string, "delta": string, "outcome": "win"|"fail" }, "confidence"?: string }

"metric-grid" — Multiple metric comparisons
  data: { "heading": string, "outcome": "win"|"fail", "metrics": [{ "label": string, "control": string, "treatment": string, "delta": string }] }

"feature-intro" — Feature showcase
  data: { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "description": string }

"feature-flow" — Step-by-step process
  data: { "heading": string, "steps": [{ "title": string, "description": string }] }

"limits" — Pricing/limits breakdown
  data: { "heading": string, "tag"?: string, "tag_color"?: "lime"|"pink"|"blue"|"violet"|"coral", "tiers": [{ "label": string, "value": string, "highlighted"?: boolean }], "offer"?: { "label": string, "text": string } }

"before-after" — Before/after comparison
  data: { "heading": string, "before": { "label": string, "items": string[] }, "after": { "label": string, "items": string[] } }

"okr" — Objectives and key results
  data: { "heading": string, "items": [{ "title": string, "value": number (0–100), "status": "on-track"|"at-risk"|"behind" }] }

"chart" — Bar chart
  data: { "heading": string, "subheading"?: string, "chart_type": "bar", "data": [{ "label": string, "value": number, "highlight"?: boolean }] }

"plans" — Roadmap items
  data: { "heading": string, "items": [{ "title": string, "description": string, "status": "planned"|"in-progress" }] }

"team-grid" — Team members
  data: { "heading": string, "members": [{ "name": string, "role": string, "emoji": string }] }

"closing" — Thank-you ending slide
  data: { "heading"?: string, "subheading"?: string }

Rules:
- Always start with "title", always end with "closing"
- 6–12 slides total
- Use specific, realistic data — no "Lorem ipsum" or placeholder text
- Choose accent colors that fit the content mood
- Make it coherent and professional`;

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

  // Verify the user is a member of this project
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

  // Call Claude API
  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `Generate a presentation deck about: ${prompt}` }],
    }),
  });

  if (!aiRes.ok) {
    const errText = await aiRes.text();
    console.error('Claude API error:', errText);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiData = await aiRes.json();
  const rawText: string = aiData.content?.[0]?.text || '';

  let deck: { title: string; tagline: string; slides: Array<{ type: string; data: unknown }> };
  try {
    // Try direct parse first
    deck = JSON.parse(rawText);
  } catch {
    // Extract JSON object from response
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) {
      return new Response(JSON.stringify({ error: 'Could not parse AI response as JSON' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    try {
      deck = JSON.parse(match[0]);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON in AI response' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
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
    // Cleanup orphaned deck
    await supabase.from('decks').delete().eq('id', deckRow.id);
    return new Response(JSON.stringify({ error: slidesErr.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ deck_id: deckRow.id, slug, slide_count: slideRows.length }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
