-- Add per-call token breakdown, engine discriminator, and latency to ai_usage
-- Enables real cost measurement and cache hit rate monitoring

ALTER TABLE ai_usage
  ADD COLUMN IF NOT EXISTS cache_creation_input_tokens integer,
  ADD COLUMN IF NOT EXISTS cache_read_input_tokens integer,
  ADD COLUMN IF NOT EXISTS engine text,        -- 'v2' | 'v2_retry' | 'v1_fallback' | 'v1' | 'outline' | 'deck' | 'critique' | 'resolve' | 'fill_chat'
  ADD COLUMN IF NOT EXISTS latency_ms integer,
  ADD COLUMN IF NOT EXISTS template_id uuid references templates(id) on delete set null,
  ADD COLUMN IF NOT EXISTS status text;        -- 'ok' | 'fallback' | 'error'

CREATE INDEX IF NOT EXISTS ai_usage_engine_model_idx ON ai_usage (engine, model, created_at DESC);
