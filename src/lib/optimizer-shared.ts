import type { ModelConfig, Provider } from "@/lib/models";

export type OptimizerProvider = Provider | "chrome-ai" | "huggingface" | "local";

export type OptimizerEngine =
  | "auto"
  | "chrome-ai"
  | "huggingface"
  | "cloud"
  | "local";

export interface ByokApiKeys {
  gemini?: string;
  openai?: string;
  anthropic?: string;
}

export interface OptimizationSuggestion {
  title: string;
  detail: string;
}

export interface OptimizationResponse {
  score: number;
  suggestions: OptimizationSuggestion[];
  rewrittenPrompt: string;
  optimizerProvider: OptimizerProvider;
  optimizerModel: string;
}

interface RawOptimizationPayload {
  score?: unknown;
  suggestions?: unknown;
  rewrittenPrompt?: unknown;
}

export function buildSystemInstruction(targetModel: ModelConfig): string {
  return [
    `You are a senior prompt engineer optimizing a user prompt targeted at ${targetModel.name} (${targetModel.providerLabel}).`,
    "Analyze the prompt for clarity, specificity, structure, and token efficiency.",
    "Return ONLY valid JSON matching this exact schema:",
    "{",
    '  "score": <integer from 1 to 10>,',
    '  "suggestions": [',
    '    { "title": "<short action title>", "detail": "<specific 1-2 sentence explanation>" }',
    "  ],",
    '  "rewrittenPrompt": "<concise, token-efficient rewrite that preserves full intent>"',
    "}",
    "Rules:",
    "- Provide 3 to 4 actionable suggestions (e.g., removing filler, adding XML/Markdown delimiters, specifying output format, tightening constraints).",
    "- Keep the rewrittenPrompt measurably tighter and clearer without losing required context or instructions.",
    "- Do not wrap the JSON in markdown fences or add extra commentary.",
  ].join("\n");
}

function stripCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function extractFirstJsonObject(text: string): string {
  const cleaned = stripCodeFences(text);
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

export function normalizeOptimizationPayload(
  rawText: string,
  optimizerProvider: OptimizerProvider,
  optimizerModel: string
): OptimizationResponse {
  const jsonText = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonText) as RawOptimizationPayload;

  const rawScore = Number(parsed.score);
  const score = Number.isFinite(rawScore)
    ? Math.min(10, Math.max(1, Math.round(rawScore)))
    : 5;

  const suggestions: OptimizationSuggestion[] = Array.isArray(parsed.suggestions)
    ? parsed.suggestions
        .filter(
          (item): item is { title: unknown; detail: unknown } =>
            typeof item === "object" && item !== null
        )
        .map((item) => ({
          title:
            typeof item.title === "string" && item.title.trim()
              ? item.title.trim()
              : "Refine prompt",
          detail:
            typeof item.detail === "string" && item.detail.trim()
              ? item.detail.trim()
              : "",
        }))
        .filter((item) => item.detail.length > 0)
        .slice(0, 4)
    : [];

  if (suggestions.length === 0) {
    throw new Error("Optimizer returned no valid suggestions");
  }

  const rewrittenPrompt =
    typeof parsed.rewrittenPrompt === "string"
      ? parsed.rewrittenPrompt.trim()
      : "";

  if (!rewrittenPrompt) {
    throw new Error("Optimizer returned an empty rewrittenPrompt");
  }

  return {
    score,
    suggestions,
    rewrittenPrompt,
    optimizerProvider,
    optimizerModel,
  };
}

const FILLER_PATTERNS: RegExp[] = [
  /^(?:hey|hi|hello)(?:\s+there)?[,!.\s]+/i,
  /\bi was wondering if you could(?:\s+possibly)?\s+/gi,
  /\bi would (?:really )?(?:like|love|appreciate)(?:\s+it)?\s+if\s+you\s+(?:could|would)\s+/gi,
  /\bcould you(?:\s+please)?\s+/gi,
  /\bcan you(?:\s+please)?\s+/gi,
  /\bwould you(?:\s+mind)?\s+/gi,
  /\bplease\s+/gi,
  /\bhelp me(?:\s+out)?(?:\s+with\s+something)?[.,\s]*/gi,
  /\bthanks(?:\s+so\s+much)?(?:\s+in\s+advance)?[!.\s]*/gi,
  /\bthank you(?:\s+so\s+much)?(?:\s+in\s+advance)?[!.\s]*/gi,
  /\bbasically,?\s+/gi,
  /\bactually,?\s+/gi,
  /\bkind of\s+/gi,
  /\bsort of\s+/gi,
  /\bsuper\s+/gi,
  /\breally\s+/gi,
  /\bjust\s+/gi,
  /\bvery\s+/gi,
];

const PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bin order to\b/gi, "to"],
  [/\bdue to the fact that\b/gi, "because"],
  [/\bat this point in time\b/gi, "now"],
  [/\ba bunch of\b/gi, "multiple"],
  [/\bthat are coming in\b/gi, "incoming"],
  [/\bmake sure that\b/gi, "ensure"],
  [/\bmake sure\b/gi, "ensure"],
  [/\bfor example,?\b/gi, "e.g.,"],
  [/\blike json or something similar\b/gi, "as JSON"],
  [/\btell me which\b/gi, "identify the"],
  [/\bgive a\b/gi, "provide a"],
  [/\bI need you to\b/gi, ""],
  [/\bI want you to\b/gi, ""],
  [/\bYou should\b/gi, ""],
];

function tightenSentence(sentence: string): string {
  let s = sentence.trim();
  s = s.replace(/\b(\w+)\s+\1\b/gi, "$1");
  s = s.replace(/^(?:and|so|also|oh),?\s+/i, "");
  s = s.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function optimizeLocally(
  prompt: string,
  targetModel: ModelConfig
): OptimizationResponse {
  let cleaned = prompt.trim();
  let fillerHits = 0;

  for (const pattern of FILLER_PATTERNS) {
    const matches = cleaned.match(pattern);
    if (matches) {
      fillerHits += matches.length;
      cleaned = cleaned.replace(pattern, " ");
    }
  }

  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    const matches = cleaned.match(pattern);
    if (matches) {
      fillerHits += matches.length;
      cleaned = cleaned.replace(pattern, replacement);
    }
  }

  cleaned = cleaned
    .replace(/\b(\w+)\s+\1\b/gi, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Tighten multi-sentence prompts and format >=3 distinct sentences as crisp bullets
  const rawSentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map(tightenSentence)
    .filter((s) => s.length > 2);

  let rewritten: string;
  if (rawSentences.length >= 3) {
    rewritten = rawSentences.map((s) => `- ${s}`).join("\n");
  } else if (rawSentences.length > 0) {
    rewritten = rawSentences.join(" ");
  } else {
    rewritten = cleaned || prompt.trim();
    rewritten = rewritten.charAt(0).toUpperCase() + rewritten.slice(1);
  }

  const hasDelimiters = /```|<[a-z_]+>|###/i.test(prompt);
  const hasOutputFormat =
    /\b(json|markdown|bullet|table|csv|xml|yaml|schema)\b/i.test(prompt);
  const hasConstraints =
    /\b(sentence|word|max|limit|only|must|strict|concise)\b/i.test(prompt);

  let score = 8;
  if (fillerHits >= 3) score -= 3;
  else if (fillerHits >= 1) score -= 1;
  if (!hasDelimiters && prompt.length > 160) score -= 1;
  if (!hasOutputFormat) score -= 1;
  if (!hasConstraints) score -= 1;
  score = Math.min(10, Math.max(1, score));

  const suggestions: OptimizationSuggestion[] = [];

  if (fillerHits > 0) {
    suggestions.push({
      title: "Remove conversational filler",
      detail: `Trimmed ${fillerHits} redundant greeting, hedging, or verbose phrase${fillerHits === 1 ? "" : "s"} to save tokens without losing intent.`,
    });
  } else {
    suggestions.push({
      title: "Use direct imperative phrasing",
      detail: `Lead with action verbs targeted at ${targetModel.name} to keep instruction overhead minimal.`,
    });
  }

  if (!hasDelimiters) {
    suggestions.push({
      title: "Add explicit input delimiters",
      detail:
        "Wrap pasted data or examples in XML tags (e.g., <input>...</input>) or triple backticks so the model separates instructions from data.",
    });
  }

  if (!hasOutputFormat) {
    suggestions.push({
      title: "Specify an output format",
      detail:
        "State the exact response structure (e.g., JSON keys, Markdown list, or single-line string) to prevent verbose preamble.",
    });
  }

  if (!hasConstraints || suggestions.length < 3) {
    suggestions.push({
      title: "Define length and edge-case rules",
      detail:
        "Add explicit bounds (sentence count, tone, or fallback behavior for ambiguous inputs) to improve consistency.",
    });
  }

  return {
    score,
    suggestions: suggestions.slice(0, 4),
    rewrittenPrompt: rewritten,
    optimizerProvider: "local",
    optimizerModel: "heuristic-v1",
  };
}
