/**
 * AI token usage logging.
 * Shared by generate-section, generate-slides, fill-from-chat.
 *
 * Fire-and-forget: DB errors never propagate to callers.
 * Always uses the service-role client passed in so RLS doesn't block INSERT.
 */

// deno-lint-ignore no-explicit-any
type SupabaseClient = any;

export interface UsageRecord {
  user_id?: string;
  org_id?: string;
  template_id?: string;
  engine: string;   // 'v2' | 'v2_retry' | 'v1_fallback' | 'v1' | 'outline' | 'deck' | 'critique' | 'resolve' | 'fill_chat'
  model: string;
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  latency_ms?: number;
  status?: string;  // 'ok' | 'fallback' | 'error'
}

/**
 * Log one Anthropic call to the ai_usage table.
 * Returns void; swallows DB errors so generation is never blocked.
 */
export async function logUsage(supabase: SupabaseClient, record: UsageRecord): Promise<void> {
  try {
    const { error } = await supabase.from('ai_usage').insert({
      user_id:                       record.user_id ?? null,
      org_id:                        record.org_id ?? null,
      template_id:                   record.template_id ?? null,
      engine:                        record.engine,
      model:                         record.model,
      input_tokens:                  record.input_tokens ?? 0,
      output_tokens:                 record.output_tokens ?? 0,
      cache_creation_input_tokens:   record.cache_creation_input_tokens ?? null,
      cache_read_input_tokens:       record.cache_read_input_tokens ?? null,
      latency_ms:                    record.latency_ms ?? null,
      status:                        record.status ?? 'ok',
    });
    if (error) console.warn('[usage] DB insert failed:', error.message);
  } catch (e) {
    console.warn('[usage] logUsage threw:', e);
  }
}

/**
 * Parse usage from an Anthropic response body.
 * Works for both streaming and non-streaming JSON responses.
 */
export function parseUsage(data: {
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}): Pick<UsageRecord, 'input_tokens' | 'output_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens'> {
  const u = data.usage ?? {};
  return {
    input_tokens:                u.input_tokens,
    output_tokens:               u.output_tokens,
    cache_creation_input_tokens: u.cache_creation_input_tokens,
    cache_read_input_tokens:     u.cache_read_input_tokens,
  };
}
