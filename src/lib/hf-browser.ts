import type { ModelConfig } from "@/lib/models";
import type {
  OptimizationMode,
  OptimizationResponse,
} from "@/lib/optimizer-shared";

export type HfLoadStatus = "idle" | "loading" | "ready" | "error";

export interface HfProgressUpdate {
  progress: number;
  status: string;
  file: string;
}

type WorkerResponse =
  | { type: "progress"; progress: number; status: string; file: string }
  | { type: "ready"; id: string; device: "webgpu" | "wasm"; modelId: string }
  | { type: "result"; id: string; result: OptimizationResponse }
  | { type: "error"; id: string; error: string };

let worker: Worker | null = null;
let readyDevice: "webgpu" | "wasm" | null = null;
const pending = new Map<
  string,
  { resolve: (value: unknown) => void; reject: (reason: Error) => void }
>();
const progressListeners = new Set<(update: HfProgressUpdate) => void>();

function ensureWorker(): Worker {
  if (typeof window === "undefined") {
    throw new Error("Hugging Face browser worker is only available in browser");
  }
  if (!worker) {
    worker = new Worker(
      new URL("../workers/hf-optimizer.worker.ts", import.meta.url),
      { type: "module" }
    );
    worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "progress") {
        for (const listener of progressListeners) {
          listener({
            progress: msg.progress,
            status: msg.status,
            file: msg.file,
          });
        }
        return;
      }

      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);

      if (msg.type === "ready") {
        readyDevice = msg.device;
        entry.resolve(msg.device);
      } else if (msg.type === "result") {
        entry.resolve(msg.result);
      } else if (msg.type === "error") {
        entry.reject(new Error(msg.error));
      }
    });
  }
  return worker;
}

export function isHuggingFaceReady(): boolean {
  return readyDevice !== null;
}

export function getHuggingFaceDevice(): "webgpu" | "wasm" | null {
  return readyDevice;
}

export function subscribeHfProgress(
  listener: (update: HfProgressUpdate) => void
): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export function loadHuggingFaceModel(): Promise<"webgpu" | "wasm"> {
  if (readyDevice) return Promise.resolve(readyDevice);
  const w = ensureWorker();
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (val) => resolve(val as "webgpu" | "wasm"),
      reject,
    });
    w.postMessage({ type: "load", id });
  });
}

export function optimizeWithHuggingFace(
  prompt: string,
  targetModel: ModelConfig,
  mode: OptimizationMode = "balanced"
): Promise<OptimizationResponse> {
  const w = ensureWorker();
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve: (val) => resolve(val as OptimizationResponse),
      reject,
    });
    w.postMessage({ type: "optimize", id, prompt, targetModel, mode });
  });
}
