export type Provider = "openai" | "anthropic" | "google";

export interface ModelConfig {
  id: string;
  name: string;
  provider: Provider;
  providerLabel: string;
  contextWindow: number;
  inputCostPer1M: number;
  description: string;
}

export const MODELS: ModelConfig[] = [
  // OpenAI
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 128_000,
    inputCostPer1M: 2.5,
    description: "Flagship multimodal model",
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o mini",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 128_000,
    inputCostPer1M: 0.15,
    description: "Fast, low-cost everyday model",
  },
  {
    id: "o3-mini",
    name: "o3-mini",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 200_000,
    inputCostPer1M: 1.1,
    description: "Compact reasoning model",
  },

  // Anthropic
  {
    id: "claude-sonnet-4-20250514",
    name: "Claude Sonnet 4",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 3.0,
    description: "Balanced intelligence and speed",
  },
  {
    id: "claude-opus-4-20250514",
    name: "Claude Opus 4",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 15.0,
    description: "Highest-capability Claude model",
  },
  {
    id: "claude-3-5-haiku-latest",
    name: "Claude 3.5 Haiku",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 0.8,
    description: "Fastest Claude model",
  },

  // Google
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 0.1,
    description: "Fast, cost-efficient Gemini model",
  },
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 1.25,
    description: "Advanced reasoning with 1M context",
  },
  {
    id: "gemini-2.0-flash",
    name: "Gemini 2.0 Flash",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 0.1,
    description: "Ultra-low-cost high-throughput model",
  },
];

export const DEFAULT_MODEL_ID = "gpt-4o";

export function getModelById(id: string): ModelConfig | undefined {
  return MODELS.find((model) => model.id === id);
}

export function getModelsByProvider(): Record<Provider, ModelConfig[]> {
  return {
    openai: MODELS.filter((m) => m.provider === "openai"),
    anthropic: MODELS.filter((m) => m.provider === "anthropic"),
    google: MODELS.filter((m) => m.provider === "google"),
  };
}

export function estimateCostUsd(tokens: number, inputCostPer1M: number): number {
  if (tokens <= 0 || inputCostPer1M <= 0) return 0;
  return (tokens / 1_000_000) * inputCostPer1M;
}
