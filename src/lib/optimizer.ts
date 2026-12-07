import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, Type } from "@google/genai";
import OpenAI from "openai";
import type { ModelConfig, Provider } from "@/lib/models";
import {
  buildSystemInstruction,
  normalizeOptimizationPayload,
  optimizeLocally,
  type ByokApiKeys,
  type OptimizationMode,
  type OptimizationResponse,
} from "@/lib/optimizer-shared";

export * from "@/lib/optimizer-shared";

// Fixed low-cost routing order regardless of targetModel.provider
const CLOUD_PROVIDER_ORDER: Provider[] = ["google", "openai", "anthropic"];

function resolveProviderKey(
  provider: Provider,
  byokKeys?: ByokApiKeys
): string | undefined {
  switch (provider) {
    case "google":
      return (
        byokKeys?.gemini?.trim() || process.env.GEMINI_API_KEY?.trim() || undefined
      );
    case "openai":
      return (
        byokKeys?.openai?.trim() || process.env.OPENAI_API_KEY?.trim() || undefined
      );
    case "anthropic":
      return (
        byokKeys?.anthropic?.trim() ||
        process.env.ANTHROPIC_API_KEY?.trim() ||
        undefined
      );
  }
}

export function resolveConfiguredProviders(
  byokKeys?: ByokApiKeys
): Provider[] {
  return CLOUD_PROVIDER_ORDER.filter((provider) =>
    Boolean(resolveProviderKey(provider, byokKeys))
  );
}

async function optimizeWithGoogle(
  prompt: string,
  targetModel: ModelConfig,
  apiKey: string,
  mode: OptimizationMode
): Promise<OptimizationResponse> {
  const optimizerModel = "gemini-3.5-flash-lite";
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: optimizerModel,
    contents: `Optimize this prompt:\n\n${prompt}`,
    config: {
      systemInstruction: buildSystemInstruction(targetModel, mode),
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

  return normalizeOptimizationPayload(response.text, "google", optimizerModel);
}

async function optimizeWithOpenAI(
  prompt: string,
  targetModel: ModelConfig,
  apiKey: string,
  mode: OptimizationMode
): Promise<OptimizationResponse> {
  const client = new OpenAI({ apiKey });
  const systemInstruction = buildSystemInstruction(targetModel, mode);
  const candidates = ["gpt-6-luna", "gpt-4o-mini"];

  let lastError: unknown;
  for (const optimizerModel of candidates) {
    try {
      const completion = await client.chat.completions.create({
        model: optimizerModel,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: `Optimize this prompt:\n\n${prompt}` },
        ],
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        throw new Error("OpenAI returned an empty response");
      }

      return normalizeOptimizationPayload(content, "openai", optimizerModel);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("OpenAI optimization failed");
}

async function optimizeWithAnthropic(
  prompt: string,
  targetModel: ModelConfig,
  apiKey: string,
  mode: OptimizationMode
): Promise<OptimizationResponse> {
  const optimizerModel = "claude-haiku-5-5";
  const client = new Anthropic({ apiKey });

  const message = await client.messages.create({
    model: optimizerModel,
    max_tokens: 2048,
    system: buildSystemInstruction(targetModel, mode),
    messages: [{ role: "user", content: `Optimize this prompt:\n\n${prompt}` }],
  });

  const textBlock = message.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Anthropic returned no text content");
  }

  return normalizePayloadSafe(textBlock.text, optimizerModel);
}

function normalizePayloadSafe(rawText: string, optimizerModel: string) {
  return normalizeOptimizationPayload(rawText, "anthropic", optimizerModel);
}

async function runProvider(
  provider: Provider,
  prompt: string,
  targetModel: ModelConfig,
  apiKey: string,
  mode: OptimizationMode
): Promise<OptimizationResponse> {
  switch (provider) {
    case "google":
      return optimizeWithGoogle(prompt, targetModel, apiKey, mode);
    case "openai":
      return optimizeWithOpenAI(prompt, targetModel, apiKey, mode);
    case "anthropic":
      return optimizeWithAnthropic(prompt, targetModel, apiKey, mode);
  }
}

export async function optimizePrompt(
  prompt: string,
  targetModel: ModelConfig,
  byokKeys?: ByokApiKeys,
  mode: OptimizationMode = "balanced"
): Promise<OptimizationResponse> {
  const providers = resolveConfiguredProviders(byokKeys);
  if (providers.length === 0) {
    return optimizeLocally(prompt, targetModel, mode);
  }

  const errors: string[] = [];
  for (const provider of providers) {
    const apiKey = resolveProviderKey(provider, byokKeys);
    if (!apiKey) continue;
    try {
      return await runProvider(provider, prompt, targetModel, apiKey, mode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Optimizer provider ${provider} failed:`, msg);
      errors.push(`${provider}: ${msg}`);
    }
  }

  throw new Error(`All configured providers failed (${errors.join("; ")})`);
}
