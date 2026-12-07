"use client";

import { Loader2 } from "lucide-react";
import { estimateCostUsd, type ModelConfig } from "@/lib/models";
import type { TokenCountMethod } from "@/lib/tokenizer";

interface TokenMetricsCardProps {
  model: ModelConfig;
  tokens: number;
  method: TokenCountMethod;
  reason?: string;
  isCounting: boolean;
  charCount: number;
  wordCount: number;
}

function formatCost(usd: number): string {
  if (usd === 0) return "$0.00000";
  if (usd < 0.00001) return "< $0.00001";
  if (usd < 0.01) return `$${usd.toFixed(5)}`;
  return `$${usd.toFixed(4)}`;
}

export function TokenMetricsCard({
  model,
  tokens,
  method,
  reason,
  isCounting,
  charCount,
  wordCount,
}: TokenMetricsCardProps) {
  const cost = estimateCostUsd(tokens, model.inputCostPer1M);
  const pct = Math.min(100, (tokens / model.contextWindow) * 100);
  const pctLabel =
    pct === 0 ? "0%" : pct < 0.01 ? "< 0.01%" : `${pct.toFixed(2)}%`;

  const barColor =
    pct > 85
      ? "bg-rose-500"
      : pct >= 60
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <section
      aria-label="Token Metrics"
      className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Input Tokens
          </span>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
              {tokens.toLocaleString()}
            </span>
            {isCounting && (
              <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <span
            title={reason}
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
              method === "exact"
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-500/30"
                : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-500/30"
            }`}
          >
            {method === "exact" ? "Exact" : "Estimated"}
          </span>
          {method === "estimated" && reason && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {reason}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
        <div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Characters
          </div>
          <div className="mt-0.5 font-mono text-sm font-medium tabular-nums">
            {charCount.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Words</div>
          <div className="mt-0.5 font-mono text-sm font-medium tabular-nums">
            {wordCount.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Est. Input Cost
          </div>
          <div className="mt-0.5 font-mono text-sm font-medium tabular-nums">
            {formatCost(cost)}
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>Context Window</span>
          <span className="font-mono tabular-nums">
            {tokens.toLocaleString()} / {model.contextWindow.toLocaleString()} (
            {pctLabel})
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-200 ${barColor}`}
            style={{ width: `${Math.max(tokens > 0 ? 1 : 0, pct)}%` }}
          />
        </div>
      </div>
    </section>
  );
}
