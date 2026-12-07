/// <reference lib="webworker" />

import { env, pipeline, type TextGenerationPipeline } from "@huggingface/transformers";
import type { ModelConfig } from "@/lib/models";
import {
  buildSystemInstruction,
  normalizeOptimizationPayload,
  optimizeLocally,
  type OptimizationMode,
} from "@/lib/optimizer-shared";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

env.allowLocalModels = false;
env.useBrowserCache = true;

type WorkerRequest =
  | { type: "load"; id: string }
  | {
      type: "optimize";
      id: string;
      prompt: string;
      targetModel: ModelConfig;
      mode: OptimizationMode;
    };

let generator: TextGenerationPipeline | null = null;
let activeDevice: "webgpu" | "wasm" = "wasm";
let loadPromise: Promise<TextGenerationPipeline> | null = null;

async function hasWebGPU(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function getGenerator(): Promise<TextGenerationPipeline> {
  if (generator) return generator;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const useWebGPU = await hasWebGPU();
    const deviceOrder: Array<"webgpu" | "wasm"> = useWebGPU
      ? ["webgpu", "wasm"]
      : ["wasm"];

    let lastError: unknown;
    for (const device of deviceOrder) {
      try {
        const pipe = await pipeline("text-generation", MODEL_ID, {
          dtype: "q4",
          device,
          progress_callback: (info: {
            status?: string;
            file?: string;
            progress?: number;
          }) => {
            self.postMessage({
              type: "progress",
              status: info.status ?? "loading",
              file: info.file ?? "",
              progress: typeof info.progress === "number" ? info.progress : 0,
            });
          },
        });
        generator = pipe;
        activeDevice = device;
        return pipe;
      } catch (err) {
        lastError = err;
      }
    }

    loadPromise = null;
    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to load browser AI model");
  })();

  return loadPromise;
}

self.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === "load") {
    try {
      await getGenerator();
      self.postMessage({
        type: "ready",
        id: msg.id,
        device: activeDevice,
        modelId: MODEL_ID,
      });
    } catch (err) {
      self.postMessage({
        type: "error",
        id: msg.id,
        error: err instanceof Error ? err.message : "Failed to initialize model",
      });
    }
    return;
  }

  if (msg.type === "optimize") {
    try {
      const pipe = await getGenerator();
      const mode: OptimizationMode = msg.mode ?? "balanced";
      const messages = [
        {
          role: "system",
          content: buildSystemInstruction(msg.targetModel, mode),
        },
        { role: "user", content: `Optimize this prompt:\n\n${msg.prompt}` },
      ];

      const maxNewTokens = Math.min(
        2048,
        Math.max(768, Math.ceil(msg.prompt.length / 2) + 400)
      );

      const output = await pipe(messages, {
        max_new_tokens: maxNewTokens,
        do_sample: false,
        return_full_text: false,
      });

      const first = Array.isArray(output) ? output[0] : output;
      const rawGen = (first as unknown as { generated_text?: unknown })
        ?.generated_text;
      const generated =
        typeof rawGen === "string"
          ? rawGen
          : Array.isArray(rawGen)
            ? String(
                (rawGen as Array<{ content?: string }>).at(-1)?.content ?? ""
              )
            : "";

      try {
        const result = normalizeOptimizationPayload(
          generated,
          "huggingface",
          "Qwen2.5-0.5B-Instruct"
        );
        self.postMessage({ type: "result", id: msg.id, result });
      } catch {
        // Fallback to upgraded heuristic if small local model output was malformed JSON
        const heuristic = optimizeLocally(
          msg.prompt,
          msg.targetModel,
          msg.mode ?? "balanced"
        );
        self.postMessage({
          type: "result",
          id: msg.id,
          result: {
            ...heuristic,
            optimizerProvider: "huggingface",
            optimizerModel: "Qwen2.5-0.5B-Instruct (assisted)",
          },
        });
      }
    } catch (err) {
      self.postMessage({
        type: "error",
        id: msg.id,
        error: err instanceof Error ? err.message : "Browser AI inference failed",
      });
    }
  }
});
