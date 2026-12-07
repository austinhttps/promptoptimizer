"use client";

import { getModelsByProvider, type ModelConfig } from "@/lib/models";

interface ModelSelectorProps {
  selectedModel: ModelConfig;
  onSelectModel: (modelId: string) => void;
}

function formatContextWindow(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_048_576).toFixed(0)}M ctx`;
  }
  return `${Math.round(tokens / 1_000)}K ctx`;
}

export function ModelSelector({
  selectedModel,
  onSelectModel,
}: ModelSelectorProps) {
  const grouped = getModelsByProvider();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="model-selector"
          className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
        >
          Target Model
        </label>
        <div className="flex items-center gap-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">
            {formatContextWindow(selectedModel.contextWindow)}
          </span>
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">
            ${selectedModel.inputCostPer1M.toFixed(2)} / 1M
          </span>
        </div>
      </div>

      <select
        id="model-selector"
        value={selectedModel.id}
        onChange={(e) => onSelectModel(e.target.value)}
        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-xs transition-colors focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-600"
      >
        <optgroup label="OpenAI">
          {grouped.openai.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name} — ${model.inputCostPer1M.toFixed(2)}/1M
            </option>
          ))}
        </optgroup>
        <optgroup label="Anthropic">
          {grouped.anthropic.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name} — ${model.inputCostPer1M.toFixed(2)}/1M
            </option>
          ))}
        </optgroup>
        <optgroup label="Google">
          {grouped.google.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name} — ${model.inputCostPer1M.toFixed(2)}/1M
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}
