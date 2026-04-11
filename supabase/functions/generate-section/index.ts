// supabase/functions/generate-section/index.ts
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const SLIDE_TYPES_DOC = `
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
`;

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
          team_configs, project_id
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

  // Verify the user is a member of the project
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
  const fieldsDefinition: Array<{ key: string; label: string; type: string }> =
    section.fields_definition || [];

  // Build user message from inputs
  const inputLines = fieldsDefinition
    .map((f: { key: string; label: string }) => {
      const val = (fill.inputs as Record<string, string>)[f.key] || '(not provided)';
      return `${f.label}: ${val}`;
    })
    .join('\n');

  const userMessage = `Team: ${fill.team_name}
Accent color: ${(teamConfig as any).accent}

Content to turn into slides:
${inputLines}

Generate slides for this team section.`;

  const systemPrompt = `You are a presentation slide generator for a team section of a larger presentation.

${section.ai_prompt || 'Generate professional slides that clearly present this team\'s information.'}

${SLIDE_TYPES_DOC}

Rules:
- Return ONLY a valid JSON array of slide objects — no markdown fences, no explanation
- Schema: [ { "type": "<slide_type>", "data": { ... } } ]
- Generate 2–6 slides that best represent the content provided
- Use specific data from the inputs — no placeholder text
- Start with a section-divider slide to introduce the team`;

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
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
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!aiRes.ok) {
    const errText = await aiRes.text();
    console.error('Claude API error:', errText);
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiData = await aiRes.json();
  const rawText: string = aiData.content?.[0]?.text || '';

  let slides: Array<{ type: string; data: unknown }>;
  try {
    slides = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\[[\s\S]*\]/);
    if (!match) {
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
      return new Response(JSON.stringify({ error: 'Could not parse AI response as JSON' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    try {
      slides = JSON.parse(match[0]);
    } catch {
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
      return new Response(JSON.stringify({ error: 'Invalid JSON in AI response' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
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
    JSON.stringify({ slide_count: slides.length }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
