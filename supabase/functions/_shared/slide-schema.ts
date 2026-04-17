/**
 * Shared slide type schema.
 * Single source of truth used by:
 *   - EMIT_SLIDES_TOOL input_schema (generate-section)
 *   - EMIT_DECK_TOOL input_schema (generate-slides)
 *   - evals/score.ts REQUIRED_FIELDS check
 */

// ---------------------------------------------------------------------------
// Required fields per slide type (mirrors evals/score.ts REQUIRED_FIELDS)
// ---------------------------------------------------------------------------
export const REQUIRED_FIELDS: Record<string, string[]> = {
  'title':                  ['heading'],
  'section-divider-color':  ['heading'],
  'section-divider-dark':   ['heading'],
  'what-why':               ['tag', 'tag_color', 'heading', 'what', 'why'],
  'results':                ['heading', 'control', 'treatment'],
  'metric-grid':            ['heading', 'outcome', 'metrics'],
  'feature-intro':          ['tag', 'tag_color', 'heading', 'description'],
  'feature-flow':           ['heading', 'steps'],
  'before-after':           ['heading', 'before', 'after'],
  'okr':                    ['heading', 'items'],
  'chart':                  ['heading', 'chart_type', 'data'],
  'plans':                  ['heading', 'items'],
  'team-grid':              ['heading', 'members'],
  'closing':                [],
  'limits':                 ['heading', 'tiers'],
};

export const VALID_TYPES = new Set(Object.keys(REQUIRED_FIELDS));

// ---------------------------------------------------------------------------
// Per-type data schemas (additionalProperties: false enforced at tool-call level)
// ---------------------------------------------------------------------------
type JSONSchema = Record<string, unknown>;

const STRING_80:  JSONSchema = { type: 'string', maxLength: 80 };
const STRING_160: JSONSchema = { type: 'string', maxLength: 160 };
const STRING_300: JSONSchema = { type: 'string', maxLength: 300 };
const STRING_ANY: JSONSchema = { type: 'string' };

const DATA_SCHEMAS: Record<string, { required: string[]; properties: Record<string, JSONSchema> }> = {
  'title': {
    required: ['heading'],
    properties: {
      heading:    STRING_80,
      subheading: STRING_160,
    },
  },
  'section-divider-color': {
    required: ['heading'],
    properties: {
      heading:    STRING_80,
      subheading: STRING_160,
    },
  },
  'section-divider-dark': {
    required: ['heading'],
    properties: {
      heading:    STRING_80,
      subheading: STRING_160,
    },
  },
  'what-why': {
    required: ['tag', 'tag_color', 'heading', 'what', 'why'],
    properties: {
      tag:       STRING_ANY,
      tag_color: STRING_ANY,
      heading:   STRING_80,
      what:      STRING_300,
      why: {
        oneOf: [
          { type: 'string' },
          { type: 'array', items: { type: 'string' } },
        ],
      },
    },
  },
  'results': {
    required: ['heading', 'control', 'treatment'],
    properties: {
      heading:   STRING_80,
      subheading:STRING_160,
      control:   { type: 'object' },
      treatment: { type: 'object' },
      p_value:   STRING_ANY,
    },
  },
  'metric-grid': {
    required: ['heading', 'outcome', 'metrics'],
    properties: {
      heading: STRING_80,
      outcome: STRING_300,
      metrics: {
        type: 'array',
        items: {
          type: 'object',
          required: ['label', 'value'],
          properties: {
            label: STRING_ANY,
            value: STRING_ANY,
            delta: STRING_ANY,
          },
        },
      },
    },
  },
  'feature-intro': {
    required: ['tag', 'tag_color', 'heading', 'description'],
    properties: {
      tag:        STRING_ANY,
      tag_color:  STRING_ANY,
      heading:    STRING_80,
      description:STRING_300,
    },
  },
  'feature-flow': {
    required: ['heading', 'steps'],
    properties: {
      heading: STRING_80,
      steps: {
        type: 'array',
        items: {
          type: 'object',
          required: ['title', 'description'],
          properties: {
            title:       STRING_80,
            description: STRING_300,
          },
        },
      },
    },
  },
  'before-after': {
    required: ['heading', 'before', 'after'],
    properties: {
      heading: STRING_80,
      before:  { type: 'object' },
      after:   { type: 'object' },
    },
  },
  'okr': {
    required: ['heading', 'items'],
    properties: {
      heading: STRING_80,
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: ['objective'],
          properties: {
            objective:   STRING_ANY,
            key_results: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  },
  'chart': {
    required: ['heading', 'chart_type', 'data'],
    properties: {
      heading:    STRING_80,
      subheading: STRING_160,
      chart_type: { type: 'string', enum: ['bar', 'line', 'pie', 'scatter'] },
      data: {
        type: 'array',
        items: {
          type: 'object',
          required: ['label', 'value'],
          properties: {
            label:     STRING_ANY,
            value:     { type: 'number' },
            highlight: { type: 'boolean' },
          },
        },
      },
    },
  },
  'plans': {
    required: ['heading', 'items'],
    properties: {
      heading: STRING_80,
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: ['title'],
          properties: {
            title:       STRING_ANY,
            description: STRING_300,
            owner:       STRING_ANY,
            quarter:     STRING_ANY,
            status:      STRING_ANY,
          },
        },
      },
    },
  },
  'team-grid': {
    required: ['heading', 'members'],
    properties: {
      heading: STRING_80,
      members: {
        type: 'array',
        items: {
          type: 'object',
          required: ['name', 'role'],
          properties: {
            name: STRING_ANY,
            role: STRING_ANY,
            // emoji field intentionally omitted — model must not populate it
          },
          additionalProperties: false,
        },
      },
    },
  },
  'closing': {
    required: [],
    properties: {
      heading:    STRING_80,
      subheading: STRING_160,
      cta:        STRING_ANY,
    },
  },
  'limits': {
    required: ['heading', 'tiers'],
    properties: {
      heading: STRING_80,
      tiers: {
        type: 'array',
        items: {
          type: 'object',
          required: ['name'],
          properties: {
            name:     STRING_ANY,
            price:    STRING_ANY,
            features: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// Discriminated union — oneOf entry per slide type
// ---------------------------------------------------------------------------
export function buildSlideUnionSchema(): JSONSchema {
  const oneOf: JSONSchema[] = Object.entries(DATA_SCHEMAS).map(([slideType, dataDef]) => ({
    type: 'object',
    required: ['type', 'data'],
    properties: {
      type: { const: slideType },
      data: {
        type: 'object',
        required: dataDef.required,
        properties: dataDef.properties,
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  }));

  return {
    type: 'array',
    minItems: 1,
    items: { oneOf },
  };
}
