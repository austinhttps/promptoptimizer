import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, Type } from "@google/genai";
import OpenAI from "openai";
import type { ModelConfig, Provider } from "@/lib/models";

export type OptimizerProvider = Provider | "local";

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

const FALLBACK_PROVIDER_ORDER: Provider[] = ["google", "openai", "anthropic"];

function hasProviderKey(provider: Provider): boolean {
  switch (provider) {
    case "google":
      return Boolean(process.env.GEMINI_API_KEY?.trim());
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY?.trim());
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  }
}

export function resolveProviderOrder(preferred: Provider): Provider[] {
  const candidates = [
    preferred,
    ...FALLBACK_PROVIDER_ORDER.filter((p) => p !== preferred),
  ];
  return candidates.filter(hasProviderKey);
}

function buildSystemInstruction(targetModel: ModelConfig): string {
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

function normalizePayload(
  rawText: string,
  optimizerProvider: OptimizerProvider,
  optimizerModel: string
): OptimizationResponse {
  const cleaned = stripCodeFences(rawText);
  const parsed = JSON.parse(cleaned) as RawOptimizationPayload;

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
  /\bcould you(?:\s+please)?\s+/gi,
  /\bcan you(?:\s+please)?\s+/gi,
  /\bplease\s+/gi,
  /\bhelp me(?:\s+out)?(?:\s+with\s+something)?[.,\s]*/gi,
  /\bthanks(?:\s+so\s+much)?(?:\s+in\s+advance)?[!.\s]*/gi,
  /\bthank you(?:\s+so\s+much)?(?:\s+in\s+advance)?[!.\s]*/gi,
  /\bbasically,?\s+/gi,
  /\bactually,?\s+/gi,
  /\bsuper\s+/gi,
  /\breally\s+/gi,
];

const PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bin order to\b/gi, "to"],
  [/\ba bunch of\b/gi, "multiple"],
  [/\bthat are coming in\b/gi, "incoming"],
  [/\bmake sure\b/gi, "ensure"],
  [/\bfor example,?\b/gi, "e.g.,"],
  [/\blike json or something similar\b/gi, "as JSON"],
  [/\btell me which\b/gi, "identify the"],
  [/\bgive a\b/gi, "provide a"],
];

function optimizeLocally(
  prompt: string,
  targetModel: ModelConfig
): OptimizationResponse {
  let rewritten = prompt.trim();
  let fillerHits = 0;

  for (const pattern of FILLER_PATTERNS) {
    const matches = rewritten.match(pattern);
    if (matches) {
      fillerHits += matches.length;
      rewritten = rewritten.replace(pattern, " ");
    }
  }

  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    if (pattern.test(rewritten)) {
      fillerHits += 1;
      rewritten = rewritten.replace(pattern, replacement);
    }
  }

  rewritten = rewritten
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!rewritten) {
    rewritten = prompt.trim();
  } else {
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
      detail: `Trimmed ${fillerHits} redundant greeting, politeness, or hedging phrase${fillerHits === 1 ? "" : "s"} to reduce input tokens without losing intent.`,
    });
  } else {
    suggestions.push({
      title: "Tighten instruction phrasing",
      detail: `Use direct imperative verbs targeted at ${targetModel.name} to keep token overhead minimal.`,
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

async function optimizeWithGoogle(
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const optimizerModel =
    targetModel.provider === "google"
      ? targetModel.id
      : "gemini-3.5-flash-lite";
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: optimizerModel,
    contents: `Optimize this prompt:\n\n${prompt}`,
    config: {
      systemInstruction: buildSystemInstruction(targetModel),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.INTEGER },
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
              },
              required: ["title", "detail"],
            },
          },
          rewrittenPrompt: { type: Type.STRING },
        },
        required: ["score", "suggestions", "rewrittenPrompt"],
      },
    },
  });

  if (!response.text) {
    throw new Error("Gemini returned an empty response");
  }

  return normalizePayload(response.text, "google", optimizerModel);
}

async function optimizeWithOpenAI(
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");

  const optimizerModel =
    targetModel.provider === "openai" ? targetModel.id : "gpt-6.2-sol";
  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: optimizerModel,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: buildSystemInstruction(targetModel) },
      { role: "user", content: `Optimize this prompt:\n\n${prompt}` },
    ],
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI returned an empty response");
  }

  return normalizePayload(content, "openai", optimizerModel);
}

async function optimizeWithAnthropic(
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured");

  const optimizerModel =
    targetModel.provider === "anthropic"
      ? targetModel.id
      : "claude-sonnet-5-5";
  const client = new Anthropic({ apiKey });

  const message = await client.messages.create({
    model: optimizerModel,
    max_tokens: 2048,
    system: buildSystemInstruction(targetModel),
    messages: [{ role: "user", content: `Optimize this prompt:\n\n${prompt}` }],
  });

  const textBlock = message.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Anthropic returned no text content");
  }

  return normalizePayload(textBlock.text, "anthropic", optimizerModel);
}

async function runProvider(
  provider: Provider,
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  switch (provider) {
    case "google":
      return optimizeWithGoogle(prompt, targetModel);
    case "openai":
      return optimizeWithOpenAI(prompt, targetModel);
    case "anthropic":
      return optimizeWithAnthropic(prompt, targetModel);
  }
}

export async function optimizePrompt(
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  const providers = resolveProviderOrder(targetModel.provider);
  if (providers.length === 0) {
    return optimizeLocally(prompt, targetModel);
  }

  const errors: string[] = [];
  for (const provider of providers) {
    try {
      return await runProvider(provider, prompt, targetModel);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Optimizer provider ${provider} failed:`, msg);
      errors.push(`${provider}: ${msg}`);
    }
  }

  throw new Error(`All configured providers failed (${errors.join("; ")})`);
}
