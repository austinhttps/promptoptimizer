import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, Type } from "@google/genai";
import OpenAI from "openai";
import type { ModelConfig, Provider } from "@/lib/models";

export interface OptimizationSuggestion {
  title: string;
  detail: string;
}

export interface OptimizationResponse {
  score: number;
  suggestions: OptimizationSuggestion[];
  rewrittenPrompt: string;
  optimizerProvider: Provider;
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
  optimizerProvider: Provider,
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

  // Use gpt-4o-mini for reliable JSON mode without o-series parameter restrictions
  const optimizerModel =
    targetModel.provider === "openai" && !targetModel.id.startsWith("o")
      ? targetModel.id
      : "gpt-4o-mini";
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
      : "claude-sonnet-4-20250514";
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

export class NoApiKeyError extends Error {
  constructor() {
    super(
      "No LLM API key configured. Add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY to .env.local and restart the server."
    );
    this.name = "NoApiKeyError";
  }
}

export async function optimizePrompt(
  prompt: string,
  targetModel: ModelConfig
): Promise<OptimizationResponse> {
  const providers = resolveProviderOrder(targetModel.provider);
  if (providers.length === 0) {
    throw new NoApiKeyError();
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
