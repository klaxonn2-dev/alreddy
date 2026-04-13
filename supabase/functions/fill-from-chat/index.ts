// supabase/functions/fill-from-chat/index.ts

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

  let body: {
    message?: string;
    fields_definition?: Array<{ key: string; label?: string; type?: string; hint?: string }>;
    current_inputs?: Record<string, string>;
    section_title?: string;
  };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, fields_definition = [], current_inputs = {}, section_title = '' } = body;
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

  const fieldDescriptions = fields_definition
    .map(f => `- key: "${f.key}", label: "${f.label || f.key}", type: "${f.type || 'text'}"${f.hint ? `, hint: "${f.hint}"` : ''}`)
    .join('\n');

  const systemPrompt = `You are a presentation fill assistant. Extract field values from the user's message and map them to the correct field keys.

Section: "${section_title}"
Fields to fill:
${fieldDescriptions || '(no fields defined)'}

RULES:
1. Return ONLY valid JSON — no markdown fences, no explanation
2. Output format: {"inputs": {"key": "value", ...}, "clarification": null}
3. If you cannot confidently map the message to any field, set inputs to {} and set clarification to a specific question asking what you need
4. Only include fields you can confidently extract — omit fields not mentioned in the message
5. For text fields, preserve the user's exact wording
6. Never invent or fabricate content — only use what the user provided
7. If message has content for multiple fields, extract all of them`;

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: message }],
    }),
  });

  if (!anthropicRes.ok) {
    return new Response(JSON.stringify({ error: 'AI request failed' }), {
      status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const anthropicData = await anthropicRes.json();
  const rawText = anthropicData.content?.[0]?.text?.trim() || '';

  let parsed: { inputs?: Record<string, string>; clarification?: string | null };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to parse AI response', raw: rawText }), {
      status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Only allow keys that exist in fields_definition
  const allowedKeys = new Set(fields_definition.map(f => f.key));
  const safeInputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.inputs || {})) {
    if (allowedKeys.has(key) && typeof value === 'string') {
      safeInputs[key] = value;
    }
  }

  return new Response(
    JSON.stringify({ inputs: safeInputs, clarification: parsed.clarification || null }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
