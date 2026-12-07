"use client";

import { diffWords } from "diff";

interface PromptDiffViewProps {
  before: string;
  after: string;
}

export function PromptDiffView({ before, after }: PromptDiffViewProps) {
  const parts = diffWords(before, after);

  return (
    <div className="whitespace-pre-wrap break-words rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
      {parts.map((part, idx) => {
        if (part.added) {
          return (
            <ins
              key={idx}
              className="rounded bg-emerald-100 px-0.5 text-emerald-900 no-underline dark:bg-emerald-950/80 dark:text-emerald-300"
            >
              {part.value}
            </ins>
          );
        }
        if (part.removed) {
          return (
            <del
              key={idx}
              className="rounded bg-rose-100 px-0.5 text-rose-900 line-through dark:bg-rose-950/80 dark:text-rose-300"
            >
              {part.value}
            </del>
          );
        }
        return <span key={idx}>{part.value}</span>;
      })}
    </div>
  );
}
