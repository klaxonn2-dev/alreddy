// supabase/functions/generate-slide-html/index.ts
// IMPORTANT: deploy with --no-verify-jwt (project uses sb_publishable_* key, not a legacy JWT anon key)
// npx supabase functions deploy generate-slide-html --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const sseHeaders = {
  ...corsHeaders,
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive',
};

const BASE_SYSTEM_PROMPT = `You are a slide design assistant. Generate HTML/CSS for a single presentation slide.

STRICT RULES — violating any rule makes the output unusable:
1. Start your response with EXACTLY ONE sentence describing what you are creating or changing (e.g. "Creating a dark slide with a large title and statistics."). End the sentence with a period.
2. On the NEXT LINE, output ONLY the raw HTML — no markdown fences, no extra explanation
3. No <script> tags or on* event attributes (onclick, onload, etc.)
4. No external URLs in src or href attributes EXCEPT https://fonts.googleapis.com in <link> tags
5. Inline styles only — no <link rel="stylesheet"> except Google Fonts
6. Root element must be exactly 1280px wide and 720px tall
7. Every user-fillable element MUST have a data-fill-key="<key>" attribute with a unique snake_case key
8. Use var(--accent, {{accent}}) for the accent color
9. Use placeholder text for data-fill-key elements (e.g. "Your title here")
10. Background should be dark (#0e0e0f or similar) unless user explicitly asks for light

When iterating on an existing slide, preserve unchanged elements exactly. Only modify what the user asks.`;

type MsgRole = 'user' | 'assistant';

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

async function fetchSkillsPrompt(projectId: string | undefined): Promise<string> {
  if (!projectId) return '';
  const { data: project } = await supabaseAdmin
    .from('projects').select('org_id').eq('id', projectId).single();
  if (!project) return '';
  const { data: skills } = await supabaseAdmin
    .from('skills')
    .select('level, prompt')
    .eq('enabled', true)
    .or(
      `level.eq.service,` +
      `and(level.eq.org,owner_id.eq.${project.org_id}),` +
      `and(level.eq.project,owner_id.eq.${projectId})`
    );
  if (!skills?.length) return '';
  const order: Record<string, number> = { service: 1, org: 2, project: 3 };
  const sorted = [...skills].sort(
    (a, b) => (order[a.level as string] ?? 9) - (order[b.level as string] ?? 9)
  );
  return `<skills>\n${sorted.map((s: { prompt: string }) => s.prompt.trim()).join('\n')}\n</skills>\n\n`;
}

async function loadHistory(sectionId: string): Promise<Array<{role: MsgRole; content: string}>> {
  const { data } = await supabaseAdmin
    .from('slide_chat_messages')
    .select('role, content')
    .eq('section_id', sectionId)
    .order('created_at', { ascending: true })
    .limit(20);
  return (data ?? []) as Array<{role: MsgRole; content: string}>;
}

async function saveMessages(sectionId: string, userMsg: string, assistantMsg: string): Promise<void> {
  await supabaseAdmin.from('slide_chat_messages').insert([
    { section_id: sectionId, role: 'user',      content: userMsg },
    { section_id: sectionId, role: 'assistant', content: assistantMsg },
  ]);
  // Trim to 30 max
  const { count } = await supabaseAdmin
    .from('slide_chat_messages')
    .select('id', { count: 'exact', head: true })
    .eq('section_id', sectionId);
  if ((count ?? 0) > 30) {
    const excess = (count ?? 0) - 30;
    const { data: oldest } = await supabaseAdmin
      .from('slide_chat_messages')
      .select('id')
      .eq('section_id', sectionId)
      .order('created_at', { ascending: true })
      .limit(excess);
    if (oldest?.length) {
      await supabaseAdmin
        .from('slide_chat_messages')
        .delete()
        .in('id', oldest.map((r: { id: string }) => r.id));
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: {
    message?: string;
    existing_html?: string | null;
    accent_color?: string;
    project_id?: string;
    section_id?: string;
  };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, existing_html, accent_color = '#7c3aed', project_id, section_id } = body;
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

  const [skillsBlock, history] = await Promise.all([
    fetchSkillsPrompt(project_id),
    section_id ? loadHistory(section_id) : Promise.resolve([]),
  ]);

  const systemPrompt = skillsBlock + BASE_SYSTEM_PROMPT.replace('{{accent}}', accent_color);

  // Build message context: existing HTML pair (if no history), then history, then new message
  const contextMessages: Array<{role: MsgRole; content: string}> = [];
  if (existing_html?.trim() && history.length === 0) {
    contextMessages.push({ role: 'user',      content: `Current slide HTML:\n${existing_html}` });
    contextMessages.push({ role: 'assistant', content: 'I have the current slide HTML.' });
  }
  contextMessages.push(...history);
  contextMessages.push({ role: 'user', content: message.trim() });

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
      stream: true,
      system: systemPrompt,
      messages: contextMessages,
    }),
  });

  if (!aiRes.ok) {
    const errText = await aiRes.text();
    console.error('Claude API error:', errText);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Pipe Anthropic SSE → our SSE to client
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const enc = new TextEncoder();

  const emit = (obj: Record<string, unknown>) =>
    writer.write(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));

  (async () => {
    const reader = aiRes.body!.getReader();
    const dec = new TextDecoder();

    let commentary = '';  // natural-language text before HTML
    let htmlBuffer = '';  // HTML content after \n<
    let htmlStarted = false;
    let inputTokens = 0;
    let outputTokens = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const raw = dec.decode(value, { stream: true });
        for (const line of raw.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;

          let evt: Record<string, unknown>;
          try { evt = JSON.parse(payload); } catch { continue; }

          if (
            evt.type === 'content_block_delta' &&
            (evt.delta as Record<string, unknown>)?.type === 'text_delta'
          ) {
            const chunk = (evt.delta as Record<string, unknown>).text as string;

            if (!htmlStarted) {
              const candidate = commentary + chunk;
              // Detect transition from prose to HTML: newline followed by an HTML tag
              const htmlIdx = candidate.search(
                /\n<[a-zA-Z][a-zA-Z0-9\-]*[\s\n>/]/
              );

              if (htmlIdx !== -1) {
                // Emit the new text portion of this chunk that comes before the boundary
                const chunkTextEnd = htmlIdx - commentary.length;
                if (chunkTextEnd > 0) {
                  await emit({ type: 'delta', text: chunk.slice(0, chunkTextEnd) });
                }
                commentary  = candidate.slice(0, htmlIdx);
                htmlBuffer  = candidate.slice(htmlIdx + 1); // skip \n, starts with <
                htmlStarted = true;
                await emit({ type: 'html_start' });
              } else {
                commentary = candidate;
                if (chunk) await emit({ type: 'delta', text: chunk });
              }
            } else {
              htmlBuffer += chunk;
            }

          } else if (evt.type === 'message_start') {
            inputTokens = ((evt.message as Record<string, unknown>)?.usage as Record<string, number>)?.input_tokens ?? 0;

          } else if (evt.type === 'message_delta') {
            outputTokens = ((evt.usage as Record<string, number>)?.output_tokens) ?? outputTokens;

          } else if (evt.type === 'message_stop') {
            let html = (htmlStarted ? htmlBuffer : commentary)
              .replace(/^```+\s*(?:html|HTML)?\s*[\r\n]+/, '')
              .replace(/[\r\n]+```+\s*$/, '')
              .trim();

            if (!html) {
              await emit({ type: 'error', message: 'Empty response from AI' });
              break;
            }

            await emit({ type: 'done', html, usage: { input_tokens: inputTokens, output_tokens: outputTokens } });

            // Persist history (fire and forget — stream is already flushed)
            if (section_id) {
              const aiContent = commentary.trim() || '✓ Слайд оновлено';
              saveMessages(section_id, message.trim(), aiContent).catch(console.error);
            }
          }
        }
      }
    } catch (err) {
      await emit({ type: 'error', message: String(err) }).catch(e => console.error('[SSE] emit error failed:', e));
    } finally {
      reader.cancel().catch(() => {});
      await writer.close().catch(() => {});
    }
  })();

  return new Response(readable, { headers: sseHeaders });
});
