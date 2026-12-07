import type { ModelConfig } from "@/lib/models";
import {
  buildSystemInstruction,
  normalizeOptimizationPayload,
  type OptimizationMode,
  type OptimizationResponse,
} from "@/lib/optimizer-shared";

export type ChromeAIAvailability = "available" | "downloadable" | "unavailable";

interface BrowserLanguageModelSession {
  prompt(input: string, options?: { responseConstraint?: object }): Promise<string>;
  destroy?: () => void;
}

interface BrowserLanguageModelStatic {
  availability(): Promise<string>;
  create(options?: {
    initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  }): Promise<BrowserLanguageModelSession>;
}

function getLanguageModelApi(): BrowserLanguageModelStatic | null {
  if (typeof globalThis === "undefined") return null;
  const g = globalThis as unknown as {
    LanguageModel?: BrowserLanguageModelStatic;
    ai?: { languageModel?: BrowserLanguageModelStatic };
  };
  return g.LanguageModel ?? g.ai?.languageModel ?? null;
}

export async function checkChromeAIAvailability(): Promise<ChromeAIAvailability> {
  const api = getLanguageModelApi();
  if (!api || typeof api.availability !== "function") {
    return "unavailable";
  }
  try {
    const status = await api.availability();
    if (status === "available" || status === "readily") return "available";
    if (status === "downloadable" || status === "after-download") {
      return "downloadable";
    }
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

const OPTIMIZATION_JSON_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 1, maximum: 10 },
    suggestions: {
      type: "array",
      minItems: 3,
      maxItems: 4,
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
        },
        required: ["title", "detail"],
      },
    },
    rewrittenPrompt: { type: "string" },
  },
  required: ["score", "suggestions", "rewrittenPrompt"],
};

export async function optimizeWithChromeAI(
  prompt: string,
  targetModel: ModelConfig,
  mode: OptimizationMode = "balanced"
): Promise<OptimizationResponse> {
  const api = getLanguageModelApi();
  if (!api) {
    throw new Error("Chrome Built-in AI (LanguageModel API) is not available.");
  }

  const session = await api.create({
    initialPrompts: [
      { role: "system", content: buildSystemInstruction(targetModel, mode) },
    ],
  });

  try {
    const raw = await session.prompt(`Optimize this prompt:\n\n${prompt}`, {
      responseConstraint: OPTIMIZATION_JSON_SCHEMA,
    });
    return normalizeOptimizationPayload(raw, "chrome-ai", "chrome-prompt-api");
  } finally {
    session.destroy?.();
  }
}
