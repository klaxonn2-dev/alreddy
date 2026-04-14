// supabase/functions/generate-slide-html/index.ts

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_PROMPT = `You are a slide design assistant. Generate HTML/CSS for a single presentation slide.

STRICT RULES — violating any rule makes the output unusable:
1. Output ONLY the raw HTML — no markdown fences, no explanation, no extra text
2. No <script> tags or on* event attributes (onclick, onload, etc.)
3. No external URLs in src or href attributes EXCEPT https://fonts.googleapis.com in <link> tags
4. Inline styles only — no <link rel="stylesheet"> except Google Fonts
5. Root element must be exactly 1280px wide and 720px tall
6. Every user-fillable element MUST have a data-fill-key="<key>" attribute with a unique snake_case key
7. Use var(--accent, {{accent}}) for the accent color
8. Use placeholder text for data-fill-key elements (e.g. "Your title here")
9. Background should be dark (#0e0e0f or similar) unless user explicitly asks for light

When iterating on an existing slide, preserve unchanged elements exactly. Only modify what the user asks.`;

type MessageRole = 'user' | 'assistant';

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

  let body: { message?: string; existing_html?: string | null; accent_color?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, existing_html, accent_color = '#7c3aed' } = body;
  if (!message?.trim()) {
    return new Response(JSON.stringify({ error: 'message is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const messages: Array<{ role: MessageRole; content: string }> = [];
  if (existing_html?.trim()) {
    messages.push({ role: 'user', content: `Current slide HTML:\n${existing_html}` });
    messages.push({ role: 'assistant', content: 'I have the current slide HTML.' });
  }
  messages.push({ role: 'user', content: message });

  const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 4096,
      system: SYSTEM_PROMPT.replace('{{accent}}', accent_color),
      messages,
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
  let html: string = aiData.content?.[0]?.text || '';

  // Strip markdown fences if Claude disobeyed rule 1
  html = html
    .replace(/^```+\s*(?:html|HTML)?\s*[\r\n]+/, '')
    .replace(/[\r\n]+```+\s*$/, '')
    .trim();

  if (!html) {
    return new Response(JSON.stringify({ error: 'Empty response from AI' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ html, usage: aiData.usage || null }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
