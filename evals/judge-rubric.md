# LLM-as-Judge Rubric — Tier-2 Eval

**Model:** claude-opus-4-6  
**Response format:** Call the `emit_evaluation` tool (defined below). No free-form text.  
**Usage:** Run at phase boundaries only (not every commit — costs ~$0.05–0.10 per deck evaluated).

---

## Tool definition

```json
{
  "name": "emit_evaluation",
  "description": "Return structured quality scores for the evaluated deck or section.",
  "input_schema": {
    "type": "object",
    "required": ["fixture_id", "narrative_coherence", "specificity", "internal_consistency", "citation_grounding", "rationale"],
    "properties": {
      "fixture_id": { "type": "string" },
      "narrative_coherence": {
        "type": "integer", "minimum": 1, "maximum": 5,
        "description": "Do the slides tell a coherent story with clear progression? 1=random sequence, 5=strong narrative arc"
      },
      "specificity": {
        "type": "integer", "minimum": 1, "maximum": 5,
        "description": "Are claims grounded in concrete facts from inputs vs. vague marketing language? 1=all generic, 5=fully specific"
      },
      "internal_consistency": {
        "type": "integer", "minimum": 1, "maximum": 5,
        "description": "Consistent tone, accent usage, no contradictions or repeated headings across slides. 1=incoherent, 5=tightly consistent"
      },
      "citation_grounding": {
        "type": "integer", "minimum": 1, "maximum": 5,
        "description": "For URL inputs: does slide content cite actual facts from the URL, not invented? 1=fully hallucinated, 5=well-grounded. If no URLs in inputs, score 5.",
        "nullable": true
      },
      "rationale": {
        "type": "string",
        "description": "2–4 sentences explaining the scores. Be specific about what is good or bad."
      },
      "worst_slide": {
        "type": "integer",
        "description": "0-indexed position of the worst slide (optional). Helps identify which type is weakest."
      }
    }
  }
}
```

---

## System prompt (paste into judge call)

```
You are an expert presentation quality evaluator. You are reviewing AI-generated presentation slides produced by a slide generation system for a dating app product team.

Your task: evaluate the deck or section below against the rubric dimensions. Be honest and critical — grade against a professional presentation standard, not a "it's AI so it's OK" standard. A score of 3 means "acceptable but room for improvement." A score of 5 means "a human expert would be satisfied with this as-is."

Dimension definitions:
- narrative_coherence (1–5): Do slides tell a story with logical flow? Is there a clear beginning, middle, end? Does each slide build on the previous?
- specificity (1–5): Are facts and claims specific to the input data provided? Or generic marketing language? Penalise: "achieved great results", "increased key metrics", "the team worked hard". Reward: "D7 retention improved from 28.3% to 32.1% (+13.4%)".
- internal_consistency (1–5): Does the deck feel like one voice wrote it? Are headings stylistically consistent? No contradictions between slides? For multi-section batches: does tone stay consistent across sections?
- citation_grounding (1–5): If URL inputs were provided and their content was fetched, does the slide reference actual facts from that content? If no URL inputs: score 5. If URL fetch failed: score based on whether the model correctly flagged this rather than hallucinating.

Anti-patterns to penalise (lower specificity score):
- "Elevate", "Seamless", "Unleash", "Next-Gen", "Game-changer"
- "John Doe", "Jane Doe", "Acme Corp"
- Round fake numbers: 1000, 5000, 10000, $100, 99.99%
- Emojis in slide data
- Exclamation marks
- Generic placeholder team names or roles

You MUST respond by calling the emit_evaluation tool. Do not write any text outside the tool call.
```

---

## Passing thresholds (from playbook)

| Dimension | Minimum acceptable | Phase B target |
|-----------|-------------------|----------------|
| narrative_coherence | ≥ 3.5 | ≥ 4.0 |
| specificity | ≥ 3.0 | ≥ 4.0 |
| internal_consistency | ≥ 3.5 | ≥ 4.0 |
| citation_grounding | ≥ 3.0 (if URL inputs) | ≥ 4.0 |

A phase is "passing" if the mean across all fixtures meets the Phase B targets above.
