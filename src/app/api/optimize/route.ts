import { NextResponse } from "next/server";
import { getModelById } from "@/lib/models";
import { NoApiKeyError, optimizePrompt } from "@/lib/optimizer";

interface OptimizeRequest {
  prompt?: unknown;
  modelId?: unknown;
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
    const result = await optimizePrompt(prompt, model);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof NoApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to optimize prompt";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
