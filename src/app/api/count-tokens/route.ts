import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { getModelById } from "@/lib/models";
import {
  countOpenAITokens,
  estimateTokensFallback,
  type TokenCountResult,
} from "@/lib/tokenizer";

interface CountTokensRequest {
  text?: unknown;
  modelId?: unknown;
  apiKeys?: unknown;
}

function getByokKey(
  raw: unknown,
  provider: "gemini" | "anthropic"
): string | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const val = (raw as Record<string, unknown>)[provider];
  return typeof val === "string" && val.trim() ? val.trim() : undefined;
}

export async function POST(request: Request) {
  let body: CountTokensRequest;
  try {
    body = (await request.json()) as CountTokensRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text : "";
  const modelId = typeof body.modelId === "string" ? body.modelId : "";

  const model = getModelById(modelId);
  if (!model) {
    return NextResponse.json(
      { error: `Unknown modelId: ${modelId}` },
      { status: 400 }
    );
  }

  if (text.length === 0) {
    return NextResponse.json<TokenCountResult>({ tokens: 0, method: "exact" });
  }

  if (model.provider === "openai") {
    return NextResponse.json<TokenCountResult>({
      tokens: countOpenAITokens(text),
      method: "exact",
    });
  }

  if (model.provider === "anthropic") {
    const apiKey =
      getByokKey(body.apiKeys, "anthropic") ||
      process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json<TokenCountResult>({
        tokens: estimateTokensFallback(text),
        method: "estimated",
        reason: "ANTHROPIC_API_KEY not configured",
      });
    }

    try {
      const client = new Anthropic({ apiKey });
      const res = await client.messages.countTokens({
        model: model.id,
        messages: [{ role: "user", content: text }],
      });
      return NextResponse.json<TokenCountResult>({
        tokens: res.input_tokens,
        method: "exact",
      });
    } catch (err) {
      console.warn("Anthropic countTokens failed, using fallback:", err);
      return NextResponse.json<TokenCountResult>({
        tokens: estimateTokensFallback(text),
        method: "estimated",
        reason: "Anthropic API unavailable",
      });
    }
  }

  // Google Gemini
  const geminiKey =
    getByokKey(body.apiKeys, "gemini") || process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    return NextResponse.json<TokenCountResult>({
      tokens: estimateTokensFallback(text),
      method: "estimated",
      reason: "GEMINI_API_KEY not configured",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const res = await ai.models.countTokens({
      model: model.id,
      contents: text,
    });
    if (typeof res.totalTokens === "number") {
      return NextResponse.json<TokenCountResult>({
        tokens: res.totalTokens,
        method: "exact",
      });
    }
    return NextResponse.json<TokenCountResult>({
      tokens: estimateTokensFallback(text),
      method: "estimated",
      reason: "Gemini countTokens returned no totalTokens",
    });
  } catch (err) {
    console.warn("Gemini countTokens failed, using fallback:", err);
    return NextResponse.json<TokenCountResult>({
      tokens: estimateTokensFallback(text),
      method: "estimated",
      reason: "Gemini API unavailable",
    });
  }
}
