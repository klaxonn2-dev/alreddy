const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function snakeToTitle(key: string): string {
  return key
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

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

  let body: { html?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { html } = body;
  if (!html?.trim()) {
    return new Response(JSON.stringify({ error: 'html is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Extract all data-fill-key attributes with their element tag names via regex
  // Matches: <tagname ...data-fill-key="key"...> or <tagname ...data-fill-key='key'...>
  const pattern = /<(\w+)[^>]*data-fill-key=["']([^"']+)["'][^>]*>/gi;
  const fields: Array<{
    key: string;
    label: string;
    type: 'text' | 'image';
    fill_mode: 'direct' | 'source' | 'both';
  }> = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const key = match[2];
    if (seen.has(key)) continue;
    seen.add(key);

    const type: 'text' | 'image' = tag === 'img' ? 'image' : 'text';
    fields.push({
      key,
      label: snakeToTitle(key),
      type,
      fill_mode: type === 'image' ? 'source' : 'both',
    });
  }

  return new Response(JSON.stringify({ fields_definition: fields }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
