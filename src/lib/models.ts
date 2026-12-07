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
    id: "gpt-6.2-astra",
    name: "GPT-6.2 Astra",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 256_000,
    inputCostPer1M: 2.5,
    description: "Flagship multimodal reasoning model",
  },
  {
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 256_000,
    inputCostPer1M: 0.3,
    description: "Fast, balanced everyday model",
  },
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    provider: "openai",
    providerLabel: "OpenAI",
    contextWindow: 200_000,
    inputCostPer1M: 0.1,
    description: "Lightweight, ultra-low-cost model",
  },

  // Anthropic
  {
    id: "claude-sonnet-5-5",
    name: "Claude 5.5 Sonnet",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 3.0,
    description: "Balanced intelligence and speed",
  },
  {
    id: "claude-opus-5-5",
    name: "Claude 5.5 Opus",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 15.0,
    description: "Highest-capability Claude model",
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude 5.5 Haiku",
    provider: "anthropic",
    providerLabel: "Anthropic",
    contextWindow: 200_000,
    inputCostPer1M: 0.8,
    description: "Fastest Claude model",
  },

  // Google
  {
    id: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 1.25,
    description: "Flagship reasoning with 1M context",
  },
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 0.3,
    description: "Fast hybrid reasoning model",
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    provider: "google",
    providerLabel: "Google",
    contextWindow: 1_048_576,
    inputCostPer1M: 0.1,
    description: "Fast, cost-efficient Gemini model",
  },
];

export const DEFAULT_MODEL_ID = "gpt-6.2-astra";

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
