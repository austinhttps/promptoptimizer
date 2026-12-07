"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eraser, FileText, Loader2, Sparkles } from "lucide-react";
import { DEFAULT_MODEL_ID, getModelById, MODELS } from "@/lib/models";
import type { OptimizationResponse } from "@/lib/optimizer";
import {
  countOpenAITokens,
  estimateTokensFallback,
  type TokenCountMethod,
  type TokenCountResult,
} from "@/lib/tokenizer";
import { ModelSelector } from "@/components/ModelSelector";
import { OptimizationPanel } from "@/components/OptimizationPanel";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TokenMetricsCard } from "@/components/TokenMetricsCard";

const SAMPLE_PROMPT = `Hey there! I was wondering if you could possibly help me out with something. Basically, I have a bunch of customer support emails that are coming in and I really need to categorize them into different buckets like billing, technical support, or feature requests. Could you please read each email that I paste below and tell me which category it belongs to, and also maybe give a super short one-sentence summary of what the customer is asking for? Oh, and please make sure the output is easy to parse programmatically, like JSON or something similar. Thanks so much in advance!`;

export function PromptWorkbench() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [prompt, setPrompt] = useState<string>("");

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

  const selectedModel = useMemo(
    () => getModelById(modelId) ?? MODELS[0],
    [modelId]
  );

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
        body: JSON.stringify({ text, modelId: targetModelId }),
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
    []
  );

  // Instant OpenAI token counting; debounced SDK counting for Anthropic & Google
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

  const handleOptimize = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isOptimizing) return;

    setIsOptimizing(true);
    setOptError(null);

    try {
      const [beforeCountRes, optimizeRes] = await Promise.all([
        countTokensForModel(prompt, selectedModel.id),
        fetch("/api/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, modelId: selectedModel.id }),
        }),
      ]);

      const optPayload = await optimizeRes.json();
      if (!optimizeRes.ok) {
        throw new Error(
          typeof optPayload?.error === "string"
            ? optPayload.error
            : "Failed to optimize prompt"
        );
      }

      const data = optPayload as OptimizationResponse;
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

  const handleUseAsInput = (rewritten: string) => {
    setPrompt(rewritten);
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
            AI.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <main className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Model Controls + Prompt Editor */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <ModelSelector
              selectedModel={selectedModel}
              onSelectModel={setModelId}
            />

            <div className="mt-5 space-y-2">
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
                rows={14}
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
            onUseAsInput={handleUseAsInput}
          />
        </div>
      </main>
    </div>
  );
}
