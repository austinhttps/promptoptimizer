"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Cpu,
  Download,
  Eraser,
  FileText,
  KeyRound,
  Loader2,
  Sparkles,
} from "lucide-react";
import { countByokKeys, loadByokKeys, saveByokKeys } from "@/lib/byok";
import {
  checkChromeAIAvailability,
  optimizeWithChromeAI,
  type ChromeAIAvailability,
} from "@/lib/chrome-ai";
import {
  getHuggingFaceDevice,
  isHuggingFaceReady,
  loadHuggingFaceModel,
  optimizeWithHuggingFace,
  subscribeHfProgress,
  type HfLoadStatus,
} from "@/lib/hf-browser";
import { DEFAULT_MODEL_ID, getModelById, MODELS } from "@/lib/models";
import {
  optimizeLocally,
  type ByokApiKeys,
  type OptimizationMode,
  type OptimizationResponse,
  type OptimizerEngine,
} from "@/lib/optimizer-shared";
import {
  countOpenAITokens,
  estimateTokensFallback,
  type TokenCountMethod,
  type TokenCountResult,
} from "@/lib/tokenizer";
import { ApiKeysModal } from "@/components/ApiKeysModal";
import { ModelSelector } from "@/components/ModelSelector";
import { OptimizationPanel } from "@/components/OptimizationPanel";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TokenMetricsCard } from "@/components/TokenMetricsCard";

const SAMPLE_PROMPT = `Hey there! I was wondering if you could possibly help me out with something. Basically, I have a bunch of customer support emails that are coming in and I really need to categorize them into different buckets like billing, technical support, or feature requests. Could you please read each email that I paste below and tell me which category it belongs to, and also maybe give a super short one-sentence summary of what the customer is asking for? Oh, and please make sure the output is easy to parse programmatically, like JSON or something similar. Thanks so much in advance!`;

export function PromptWorkbench() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [prompt, setPrompt] = useState<string>("");
  const [engine, setEngine] = useState<OptimizerEngine>("auto");
  const [mode, setMode] = useState<OptimizationMode>("balanced");

  // BYOK state (localStorage-only)
  const [byokKeys, setByokKeys] = useState<ByokApiKeys>({});
  const [isKeysOpen, setIsKeysOpen] = useState(false);

  // Browser AI states
  const [chromeAIStatus, setChromeAIStatus] =
    useState<ChromeAIAvailability>("unavailable");
  const [hfStatus, setHfStatus] = useState<HfLoadStatus>(() =>
    isHuggingFaceReady() ? "ready" : "idle"
  );
  const [hfDevice, setHfDevice] = useState<"webgpu" | "wasm" | null>(() =>
    getHuggingFaceDevice()
  );
  const [hfProgress, setHfProgress] = useState<number>(0);
  const [hfProgressLabel, setHfProgressLabel] = useState<string>("");

  // Live token metrics state (for Anthropic/Google async calls)
  const [asyncTokenResult, setAsyncTokenResult] =
    useState<TokenCountResult | null>(null);
  const [isCounting, setIsCounting] = useState(false);

  // Optimization state
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);
  const [optResult, setOptResult] = useState<OptimizationResponse | null>(null);
  const [analyzedPrompt, setAnalyzedPrompt] = useState<string>("");
  const [beforeTokens, setBeforeTokens] = useState<number | null>(null);
  const [afterTokens, setAfterTokens] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setByokKeys(loadByokKeys());
    });
    checkChromeAIAvailability().then((status) => {
      if (active) setChromeAIStatus(status);
    });
    const unsubscribe = subscribeHfProgress((update) => {
      if (!active) return;
      if (update.progress > 0) {
        setHfProgress(Math.min(100, Math.round(update.progress)));
      }
      if (update.file) {
        setHfProgressLabel(update.file);
      } else if (update.status) {
        setHfProgressLabel(update.status);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const selectedModel = useMemo(
    () => getModelById(modelId) ?? MODELS[0],
    [modelId]
  );

  const byokCount = useMemo(() => countByokKeys(byokKeys), [byokKeys]);

  const countTokensForModel = useCallback(
    async (
      text: string,
      targetModelId: string,
      signal?: AbortSignal
    ): Promise<TokenCountResult> => {
      const target = getModelById(targetModelId);
      if (!text) return { tokens: 0, method: "exact" };
      if (target?.provider === "openai") {
        return { tokens: countOpenAITokens(text), method: "exact" };
      }
      const res = await fetch("/api/count-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          modelId: targetModelId,
          apiKeys: byokKeys,
        }),
        signal,
      });
      if (!res.ok) {
        return {
          tokens: estimateTokensFallback(text),
          method: "estimated",
          reason: "Token counter request failed",
        };
      }
      return (await res.json()) as TokenCountResult;
    },
    [byokKeys]
  );

  const openAILiveTokens = useMemo(() => {
    if (selectedModel.provider !== "openai") return null;
    return {
      tokens: countOpenAITokens(prompt),
      method: "exact" as TokenCountMethod,
    };
  }, [prompt, selectedModel.provider]);

  useEffect(() => {
    if (selectedModel.provider === "openai" || !prompt) {
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setIsCounting(true);
      try {
        const result = await countTokensForModel(
          prompt,
          selectedModel.id,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setAsyncTokenResult(result);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setAsyncTokenResult({
            tokens: estimateTokensFallback(prompt),
            method: "estimated",
            reason: "Network error",
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsCounting(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [prompt, selectedModel.id, selectedModel.provider, countTokensForModel]);

  const activeTokens =
    selectedModel.provider === "openai"
      ? (openAILiveTokens?.tokens ?? 0)
      : prompt.length === 0
        ? 0
        : (asyncTokenResult?.tokens ?? estimateTokensFallback(prompt));

  const activeMethod: TokenCountMethod =
    selectedModel.provider === "openai"
      ? "exact"
      : prompt.length === 0
        ? "exact"
        : (asyncTokenResult?.method ?? "estimated");

  const activeReason =
    selectedModel.provider === "openai"
      ? undefined
      : asyncTokenResult?.reason;

  const charCount = prompt.length;
  const wordCount = useMemo(() => {
    const trimmed = prompt.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [prompt]);

  const handleLoadBrowserAI = async () => {
    if (hfStatus === "loading" || hfStatus === "ready") return;
    setHfStatus("loading");
    setHfProgress(0);
    setHfProgressLabel("Initializing Web Worker...");
    try {
      const device = await loadHuggingFaceModel();
      setHfDevice(device);
      setHfProgress(100);
      setHfStatus("ready");
    } catch (err) {
      setHfStatus("error");
      setHfProgressLabel(
        err instanceof Error ? err.message : "Failed to load model"
      );
    }
  };

  const runServerOptimize = async (): Promise<OptimizationResponse> => {
    const optimizeRes = await fetch("/api/optimize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        modelId: selectedModel.id,
        apiKeys: byokKeys,
        mode,
      }),
    });
    const optPayload = await optimizeRes.json();
    if (!optimizeRes.ok) {
      throw new Error(
        typeof optPayload?.error === "string"
          ? optPayload.error
          : "Failed to optimize prompt"
      );
    }
    return optPayload as OptimizationResponse;
  };

  const runSelectedEngine = async (): Promise<OptimizationResponse> => {
    if (engine === "local") {
      return optimizeLocally(prompt, selectedModel, mode);
    }

    if (engine === "chrome-ai") {
      return optimizeWithChromeAI(prompt, selectedModel, mode);
    }

    if (engine === "huggingface") {
      if (!isHuggingFaceReady()) {
        setHfStatus("loading");
        const device = await loadHuggingFaceModel();
        setHfDevice(device);
        setHfProgress(100);
        setHfStatus("ready");
      }
      return optimizeWithHuggingFace(prompt, selectedModel, mode);
    }

    if (engine === "cloud") {
      return runServerOptimize();
    }

    // Auto mode: BYOK cloud -> Chrome AI (if ready) -> HF Browser AI (if loaded) -> Server / Heuristic
    if (byokCount > 0) {
      return runServerOptimize();
    }
    if (chromeAIStatus === "available") {
      try {
        return await optimizeWithChromeAI(prompt, selectedModel, mode);
      } catch {
        // Fall through to next tier
      }
    }
    if (hfStatus === "ready" || isHuggingFaceReady()) {
      try {
        return await optimizeWithHuggingFace(prompt, selectedModel, mode);
      } catch {
        // Fall through to server / heuristic
      }
    }
    return runServerOptimize();
  };

  const handleOptimize = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isOptimizing) return;

    setIsOptimizing(true);
    setOptError(null);

    try {
      const [beforeCountRes, data] = await Promise.all([
        countTokensForModel(prompt, selectedModel.id),
        runSelectedEngine(),
      ]);

      const afterCountRes = await countTokensForModel(
        data.rewrittenPrompt,
        selectedModel.id
      );

      setAnalyzedPrompt(prompt);
      setBeforeTokens(beforeCountRes.tokens);
      setAfterTokens(afterCountRes.tokens);
      setOptResult(data);
    } catch (err) {
      setOptError(
        err instanceof Error ? err.message : "Failed to optimize prompt"
      );
      setOptResult(null);
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleSaveByokKeys = (nextKeys: ByokApiKeys) => {
    const saved = saveByokKeys(nextKeys);
    setByokKeys(saved);
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Prompt Optimizer
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Count tokens & input costs across models, then tighten prompts with
            browser or cloud AI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsKeysOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>API Keys</span>
            {byokCount > 0 && (
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {byokCount}
              </span>
            )}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Model Controls + Engine + Prompt Editor */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <ModelSelector
              selectedModel={selectedModel}
              onSelectModel={setModelId}
            />

            {/* Optimizer Engine Selector */}
            <div className="mt-4 space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="engine-selector"
                  className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Optimizer Engine
                </label>
                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  {chromeAIStatus === "available"
                    ? "Chrome AI ready"
                    : hfStatus === "ready"
                      ? `HF Ready (${hfDevice?.toUpperCase() ?? "WASM"})`
                      : byokCount > 0
                        ? `${byokCount} BYOK key${byokCount > 1 ? "s" : ""}`
                        : "Zero-config"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="engine-selector"
                  value={engine}
                  onChange={(e) => setEngine(e.target.value as OptimizerEngine)}
                  className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 shadow-xs transition-colors focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-600"
                >
                  <option value="auto">
                    Auto (BYOK / Chrome AI / HF / Heuristic)
                  </option>
                  <option
                    value="chrome-ai"
                    disabled={chromeAIStatus === "unavailable"}
                  >
                    Chrome Built-in AI (
                    {chromeAIStatus === "available"
                      ? "Available"
                      : chromeAIStatus === "downloadable"
                        ? "Downloadable"
                        : "Unavailable"}
                    )
                  </option>
                  <option value="huggingface">
                    Hugging Face (Browser Qwen2.5-0.5B)
                  </option>
                  <option value="cloud">Cloud / BYOK (/api/optimize)</option>
                  <option value="local">Local Heuristic (Instant)</option>
                </select>

                {(engine === "huggingface" || engine === "auto") &&
                  hfStatus !== "ready" && (
                    <button
                      type="button"
                      onClick={handleLoadBrowserAI}
                      disabled={hfStatus === "loading"}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      {hfStatus === "loading" ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading ({hfProgress}%)
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          Load Browser AI
                        </>
                      )}
                    </button>
                  )}

                {hfStatus === "ready" && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 font-mono text-[11px] font-medium text-violet-700 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300">
                    <Cpu className="h-3.5 w-3.5" />
                    {hfDevice?.toUpperCase() ?? "WASM"}
                  </span>
                )}
              </div>

              {hfStatus === "loading" && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-violet-500 transition-all duration-200"
                      style={{ width: `${Math.max(4, hfProgress)}%` }}
                    />
                  </div>
                  {hfProgressLabel && (
                    <div className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      {hfProgressLabel}
                    </div>
                  )}
                </div>
              )}

              {hfStatus === "error" && hfProgressLabel && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  Browser AI load failed: {hfProgressLabel}
                </p>
              )}

              {/* Optimization Mode Toggle */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mode:{" "}
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {mode === "balanced"
                      ? "Lossless clarity & structure"
                      : "Prioritize shorter tokens"}
                  </span>
                </span>
                <div
                  role="group"
                  aria-label="Optimization mode"
                  className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <button
                    type="button"
                    aria-pressed={mode === "balanced"}
                    onClick={() => setMode("balanced")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      mode === "balanced"
                        ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    }`}
                  >
                    Balanced
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "compact"}
                    onClick={() => setMode("compact")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      mode === "compact"
                        ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    }`}
                  >
                    Compact
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="prompt-input"
                  className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Prompt
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrompt(SAMPLE_PROMPT)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Load sample
                  </button>
                  {prompt.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPrompt("")}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id="prompt-input"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={12}
                placeholder="Paste or type your prompt here..."
                className="w-full resize-y rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-600 dark:focus:bg-zinc-950"
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {selectedModel.provider === "openai"
                  ? "Client-side o200k_base tokenizer"
                  : "Server SDK tokenizer (400ms debounce)"}
              </span>

              <button
                type="button"
                onClick={handleOptimize}
                disabled={!prompt.trim() || isOptimizing}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {isOptimizing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Optimizing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Optimize Prompt
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Token Metrics + AI Suggestions + Diff/Rewritten */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <TokenMetricsCard
            model={selectedModel}
            tokens={activeTokens}
            method={activeMethod}
            reason={activeReason}
            isCounting={
              selectedModel.provider !== "openai" &&
              prompt.length > 0 &&
              isCounting
            }
            charCount={charCount}
            wordCount={wordCount}
          />

          <OptimizationPanel
            model={selectedModel}
            originalPrompt={analyzedPrompt}
            beforeTokens={beforeTokens}
            afterTokens={afterTokens}
            result={optResult}
            isOptimizing={isOptimizing}
            error={optError}
            onUseAsInput={setPrompt}
          />
        </div>
      </main>

      <ApiKeysModal
        key={isKeysOpen ? "open" : "closed"}
        open={isKeysOpen}
        initialKeys={byokKeys}
        onClose={() => setIsKeysOpen(false)}
        onSave={handleSaveByokKeys}
      />
    </div>
  );
}
