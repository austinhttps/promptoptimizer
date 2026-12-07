import { NextResponse } from "next/server";
import { getModelById } from "@/lib/models";
import {
  optimizePrompt,
  type ByokApiKeys,
  type OptimizationMode,
} from "@/lib/optimizer";

interface OptimizeRequest {
  prompt?: unknown;
  modelId?: unknown;
  apiKeys?: unknown;
  mode?: unknown;
}

function sanitizeApiKeys(raw: unknown): ByokApiKeys | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const obj = raw as Record<string, unknown>;
  const keys: ByokApiKeys = {};
  if (typeof obj.gemini === "string" && obj.gemini.trim()) {
    keys.gemini = obj.gemini.trim();
  }
  if (typeof obj.openai === "string" && obj.openai.trim()) {
    keys.openai = obj.openai.trim();
  }
  if (typeof obj.anthropic === "string" && obj.anthropic.trim()) {
    keys.anthropic = obj.anthropic.trim();
  }
  return Object.keys(keys).length > 0 ? keys : undefined;
}

export async function POST(request: Request) {
  let body: OptimizeRequest;
  try {
    body = (await request.json()) as OptimizeRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const modelId = typeof body.modelId === "string" ? body.modelId : "";

  if (!prompt) {
    return NextResponse.json(
      { error: "Prompt cannot be empty" },
      { status: 400 }
    );
  }

  const model = getModelById(modelId);
  if (!model) {
    return NextResponse.json(
      { error: `Unknown modelId: ${modelId}` },
      { status: 400 }
    );
  }

  try {
    const apiKeys = sanitizeApiKeys(body.apiKeys);
    const mode: OptimizationMode =
      body.mode === "compact" ? "compact" : "balanced";
    const result = await optimizePrompt(prompt, model, apiKeys, mode);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to optimize prompt";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
