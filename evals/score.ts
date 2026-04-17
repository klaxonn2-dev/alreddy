/**
 * evals/score.ts — Tier-1 deterministic scoring functions.
 * No network calls. Takes slide JSON, returns scores.
 */

// ---------------------------------------------------------------------------
// Slide type schemas — required fields per type
// ---------------------------------------------------------------------------
const REQUIRED_FIELDS: Record<string, string[]> = {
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

const VALID_TYPES = new Set(Object.keys(REQUIRED_FIELDS));

// ---------------------------------------------------------------------------
// Anti-pattern lists (from DESIGN.md §8 + playbook)
// ---------------------------------------------------------------------------
const ANTI_PATTERN_WORDS = [
  'Elevate', 'Seamless', 'Unleash', 'Next-Gen', 'Next Gen', 'Game-changer',
  'Game changer', 'Innovative', 'Revolutionary', 'Synergy', 'Leverage',
  'Empower', 'Cutting-edge', 'State-of-the-art', 'Best-in-class',
];

const ANTI_PATTERN_NAMES = [
  'John Doe', 'Jane Doe', 'Acme Corp', 'Acme', 'Lorem ipsum',
  'Company Name', 'User Name', 'Your Name',
];

// Round fake numbers that signal hallucination: powers of 10 and clean multiples
const ROUND_NUMBER_PATTERNS = [
  /\b(1000|5000|10000|50000|100000)\b/,
  /\b(100%|99\.99%|\$100\.00|\$1000\.00)\b/,
];

// Emojis in data fields (unicode ranges)
const EMOJI_PATTERN = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/u;

const EXCLAMATION_PATTERN = /!/;

export interface Slide {
  type: string;
  data: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// 1. Schema validity — 0 or 1
// ---------------------------------------------------------------------------
export function checkSchemaValidity(slides: Slide[]): {
  score: 0 | 1;
  violations: string[];
} {
  const violations: string[] = [];

  if (!Array.isArray(slides) || slides.length === 0) {
    return { score: 0, violations: ['Empty or non-array slides'] };
  }

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];

    if (typeof slide !== 'object' || slide === null) {
      violations.push(`slides[${i}]: not an object`);
      continue;
    }

    if (!slide.type || typeof slide.type !== 'string') {
      violations.push(`slides[${i}]: missing or invalid type`);
      continue;
    }

    if (!VALID_TYPES.has(slide.type)) {
      violations.push(`slides[${i}]: unknown type "${slide.type}"`);
      continue;
    }

    const required = REQUIRED_FIELDS[slide.type];
    const data = slide.data;

    if (required.length > 0 && (typeof data !== 'object' || data === null)) {
      violations.push(`slides[${i}] (${slide.type}): missing data object`);
      continue;
    }

    for (const field of required) {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        violations.push(`slides[${i}] (${slide.type}): missing required field "${field}"`);
      }
    }
  }

  return {
    score: violations.length === 0 ? 1 : 0,
    violations,
  };
}

// ---------------------------------------------------------------------------
// 2. Anti-pattern grep — returns count of hits (lower is better)
// ---------------------------------------------------------------------------
export interface AntiPatternHit {
  slideIndex: number;
  field: string;
  pattern: string;
  snippet: string;
}

export function checkAntiPatterns(slides: Slide[]): {
  hitCount: number;
  hits: AntiPatternHit[];
} {
  const hits: AntiPatternHit[] = [];

  function scanValue(value: unknown, slideIndex: number, path: string): void {
    if (typeof value === 'string') {
      for (const word of ANTI_PATTERN_WORDS) {
        if (value.toLowerCase().includes(word.toLowerCase())) {
          hits.push({ slideIndex, field: path, pattern: `word:${word}`, snippet: value.slice(0, 80) });
        }
      }
      for (const name of ANTI_PATTERN_NAMES) {
        if (value.toLowerCase().includes(name.toLowerCase())) {
          hits.push({ slideIndex, field: path, pattern: `name:${name}`, snippet: value.slice(0, 80) });
        }
      }
      for (const rx of ROUND_NUMBER_PATTERNS) {
        if (rx.test(value)) {
          hits.push({ slideIndex, field: path, pattern: `round_number`, snippet: value.slice(0, 80) });
        }
      }
      if (EMOJI_PATTERN.test(value)) {
        hits.push({ slideIndex, field: path, pattern: `emoji`, snippet: value.slice(0, 80) });
      }
      if (EXCLAMATION_PATTERN.test(value)) {
        hits.push({ slideIndex, field: path, pattern: `exclamation`, snippet: value.slice(0, 80) });
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, idx) => scanValue(item, slideIndex, `${path}[${idx}]`));
    } else if (typeof value === 'object' && value !== null) {
      for (const [k, v] of Object.entries(value)) {
        scanValue(v, slideIndex, `${path}.${k}`);
      }
    }
  }

  slides.forEach((slide, i) => scanValue(slide.data, i, 'data'));

  return { hitCount: hits.length, hits };
}

// ---------------------------------------------------------------------------
// 3. Structural diversity — unique types / total slides
// ---------------------------------------------------------------------------
export function checkStructuralDiversity(slides: Slide[]): {
  score: number;  // 0–1
  uniqueTypes: string[];
  totalSlides: number;
} {
  if (!slides.length) return { score: 0, uniqueTypes: [], totalSlides: 0 };
  const unique = [...new Set(slides.map(s => s.type))];
  return {
    score: Math.round((unique.length / slides.length) * 100) / 100,
    uniqueTypes: unique,
    totalSlides: slides.length,
  };
}

// ---------------------------------------------------------------------------
// 4. Length sanity
// ---------------------------------------------------------------------------
export interface LengthViolation {
  slideIndex: number;
  field: string;
  length: number;
  limit: number;
}

export function checkLengthSanity(
  slides: Slide[],
  deckSlideCountMin = 6,
  deckSlideCountMax = 12,
  sectionSlideCountMin = 2,
  sectionSlideCountMax = 6,
  isSectionFill = false,
): {
  pass: boolean;
  slideCountOk: boolean;
  violations: LengthViolation[];
} {
  const violations: LengthViolation[] = [];
  const minCount = isSectionFill ? sectionSlideCountMin : deckSlideCountMin;
  const maxCount = isSectionFill ? sectionSlideCountMax : deckSlideCountMax;
  const slideCountOk = slides.length >= minCount && slides.length <= maxCount;

  const HEADING_MAX = 80;
  const DESC_MAX = 300;
  const STEP_TITLE_MAX = 60;

  for (let i = 0; i < slides.length; i++) {
    const { data } = slides[i];
    if (!data) continue;

    const headingStr = data.heading as string | undefined;
    if (headingStr && headingStr.length > HEADING_MAX) {
      violations.push({ slideIndex: i, field: 'heading', length: headingStr.length, limit: HEADING_MAX });
    }

    const descStr = data.description as string | undefined;
    if (descStr && descStr.length > DESC_MAX) {
      violations.push({ slideIndex: i, field: 'description', length: descStr.length, limit: DESC_MAX });
    }

    const steps = data.steps as Array<{ title?: string; description?: string }> | undefined;
    if (Array.isArray(steps)) {
      steps.forEach((step, si) => {
        if (step?.title && step.title.length > STEP_TITLE_MAX) {
          violations.push({ slideIndex: i, field: `steps[${si}].title`, length: step.title.length, limit: STEP_TITLE_MAX });
        }
      });
    }
  }

  return { pass: slideCountOk && violations.length === 0, slideCountOk, violations };
}

// ---------------------------------------------------------------------------
// 5. Citation coverage — % of URL inputs that have a grounded claim in output
// (simple heuristic: look for domain name or key noun phrases from URL fields)
// ---------------------------------------------------------------------------
export function checkCitationCoverage(
  slides: Slide[],
  urlInputValues: string[],  // actual URL strings from inputs
): {
  score: number;  // 0–1, proportion of URLs cited
  checked: number;
  cited: number;
  details: Array<{ url: string; cited: boolean }>;
} {
  if (!urlInputValues.length) return { score: 1, checked: 0, cited: 0, details: [] };

  // Flatten all slide text for searching
  const allText = JSON.stringify(slides).toLowerCase();

  const details = urlInputValues.map(url => {
    try {
      const parsed = new URL(url);
      // Check if domain or meaningful path segment appears in slide text
      const domain = parsed.hostname.replace('www.', '');
      const pathParts = parsed.pathname.split('/').filter(p => p.length > 3);
      const cited = allText.includes(domain) ||
        pathParts.some(p => allText.includes(p.replace(/-/g, ' ').toLowerCase()));
      return { url, cited };
    } catch {
      return { url, cited: false };
    }
  });

  const cited = details.filter(d => d.cited).length;
  return {
    score: Math.round((cited / urlInputValues.length) * 100) / 100,
    checked: urlInputValues.length,
    cited,
    details,
  };
}

// ---------------------------------------------------------------------------
// Composite tier-1 score
// ---------------------------------------------------------------------------
export interface Tier1Score {
  schemaValidity: ReturnType<typeof checkSchemaValidity>;
  antiPatterns: ReturnType<typeof checkAntiPatterns>;
  structuralDiversity: ReturnType<typeof checkStructuralDiversity>;
  lengthSanity: ReturnType<typeof checkLengthSanity>;
  citationCoverage: ReturnType<typeof checkCitationCoverage>;
  pass: boolean;  // overall pass: schemaValidity=1 + antiPatterns.hitCount≤1 + lengthSanity.pass
}

export function scoreTier1(
  slides: Slide[],
  urlInputValues: string[] = [],
  isSectionFill = false,
): Tier1Score {
  const schemaValidity  = checkSchemaValidity(slides);
  const antiPatterns    = checkAntiPatterns(slides);
  const diversity       = checkStructuralDiversity(slides);
  const length          = checkLengthSanity(slides, 6, 12, 2, 6, isSectionFill);
  const citation        = checkCitationCoverage(slides, urlInputValues);

  return {
    schemaValidity,
    antiPatterns,
    structuralDiversity: diversity,
    lengthSanity: length,
    citationCoverage: citation,
    pass: schemaValidity.score === 1 && antiPatterns.hitCount <= 1 && length.pass,
  };
}
