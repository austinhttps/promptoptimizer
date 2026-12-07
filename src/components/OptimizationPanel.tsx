"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Copy,
  Sparkles,
  Upload,
} from "lucide-react";
import { estimateCostUsd, type ModelConfig } from "@/lib/models";
import type {
  OptimizationResponse,
  OptimizerProvider,
} from "@/lib/optimizer-shared";
import { PromptDiffView } from "@/components/PromptDiffView";

interface OptimizationPanelProps {
  model: ModelConfig;
  originalPrompt: string;
  beforeTokens: number | null;
  afterTokens: number | null;
  result: OptimizationResponse | null;
  isOptimizing: boolean;
  error: string | null;
  onUseAsInput: (rewritten: string) => void;
}

function formatSavingsCost(deltaUsd: number): string {
  const abs = Math.abs(deltaUsd);
  const sign = deltaUsd < 0 ? "-" : "+";
  if (abs === 0) return "$0.00000";
  if (abs < 0.00001) return `${sign}< $0.00001`;
  return `${sign}$${abs.toFixed(5)}`;
}

function getEngineBadge(provider: OptimizerProvider): {
  label: string;
  className: string;
} {
  switch (provider) {
    case "chrome-ai":
      return {
        label: "Chrome AI",
        className:
          "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-500/30",
      };
    case "huggingface":
      return {
        label: "Browser AI (HF)",
        className:
          "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-500/30",
      };
    case "local":
      return {
        label: "Heuristic",
        className:
          "bg-zinc-100 text-zinc-700 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
      };
    default:
      return {
        label: "Cloud AI",
        className:
          "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-500/30",
      };
  }
}

export function OptimizationPanel({
  model,
  originalPrompt,
  beforeTokens,
  afterTokens,
  result,
  isOptimizing,
  error,
  onUseAsInput,
}: OptimizationPanelProps) {
  const [activeTab, setActiveTab] = useState<"rewritten" | "diff">("rewritten");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.rewrittenPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  if (isOptimizing) {
    return (
      <section
        aria-label="Prompt Optimization"
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <Sparkles className="h-4 w-4 animate-pulse text-zinc-500" />
          Analyzing prompt structure and token efficiency...
        </div>
        <div className="mt-4 space-y-3">
          <div className="h-14 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
          <div className="h-24 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
          <div className="h-32 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section
        aria-label="Optimization Error"
        className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">Optimization failed</h3>
            <p className="text-sm leading-relaxed opacity-90">{error}</p>
          </div>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section
        aria-label="Prompt Optimization"
        className="rounded-xl border border-dashed border-zinc-300 bg-white/60 p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/40"
      >
        <Sparkles className="mx-auto h-6 w-6 text-zinc-400" />
        <h3 className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Ready to optimize
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Enter a prompt on the left and click{" "}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Optimize Prompt
          </span>{" "}
          to get a clarity score, actionable edits, a token-efficient rewrite,
          and before/after savings.
        </p>
      </section>
    );
  }

  const hasTokenStats = beforeTokens !== null && afterTokens !== null;
  const delta = hasTokenStats ? afterTokens - beforeTokens : 0;
  const pctChange =
    hasTokenStats && beforeTokens > 0 ? (delta / beforeTokens) * 100 : 0;
  const costDelta = hasTokenStats
    ? estimateCostUsd(afterTokens, model.inputCostPer1M) -
      estimateCostUsd(beforeTokens, model.inputCostPer1M)
    : 0;
  const isSaved = delta <= 0;

  const scoreBadgeStyle =
    result.score >= 8
      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-500/30"
      : result.score >= 5
        ? "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-500/30"
        : "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-500/30";

  const engineBadge = getEngineBadge(result.optimizerProvider);

  return (
    <section
      aria-label="Optimization Results"
      className="space-y-5 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      {/* Header: Score + Optimizer Info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Clarity & Efficiency
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ring-1 ${scoreBadgeStyle}`}
          >
            {result.score} / 10
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${engineBadge.className}`}
          >
            {engineBadge.label}
          </span>
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            via {result.optimizerModel}
          </span>
        </div>
      </div>

      {result.optimizerProvider === "local" && (
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          Running on the zero-config local heuristic. Load{" "}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            Browser AI (HF)
          </span>{" "}
          or add optional{" "}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            API Keys
          </span>{" "}
          for LLM-powered rewrites.
        </div>
      )}

      {/* Before vs After Token Savings */}
      {hasTokenStats && (
        <div className="grid grid-cols-3 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Before
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums">
              {beforeTokens.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-zinc-500">
                tok
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              After
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums">
              {afterTokens.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-zinc-500">
                tok
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Delta
            </div>
            <div
              className={`mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                isSaved
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {isSaved ? (
                <ArrowDownRight className="h-4 w-4 shrink-0" />
              ) : (
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              )}
              <span>
                {delta > 0 ? `+${delta}` : delta} ({pctChange > 0 ? "+" : ""}
                {pctChange.toFixed(1)}%)
              </span>
            </div>
            <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {formatSavingsCost(costDelta)} / call
            </div>
          </div>
        </div>
      )}

      {/* Actionable Suggestions */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Suggestions
        </h3>
        <ul className="space-y-2">
          {result.suggestions.map((item, idx) => (
            <li
              key={idx}
              className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-3 dark:border-zinc-800/80 dark:bg-zinc-950/60"
            >
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-400">
                  0{idx + 1}
                </span>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {item.title}
                </span>
              </div>
              <p className="mt-1 pl-6 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {item.detail}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* Rewritten Prompt & Diff Tabs */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "rewritten"}
              onClick={() => setActiveTab("rewritten")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === "rewritten"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Rewritten
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "diff"}
              onClick={() => setActiveTab("diff")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === "diff"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Diff
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onUseAsInput(result.rewrittenPrompt)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <Upload className="h-3.5 w-3.5" />
              Use as Input
            </button>
          </div>
        </div>

        {activeTab === "rewritten" ? (
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
            {result.rewrittenPrompt}
          </pre>
        ) : (
          <PromptDiffView
            before={originalPrompt}
            after={result.rewrittenPrompt}
          />
        )}
      </div>
    </section>
  );
}
