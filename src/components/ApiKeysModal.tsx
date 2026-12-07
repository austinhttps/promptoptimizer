"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import type { ByokApiKeys } from "@/lib/optimizer-shared";

interface ApiKeysModalProps {
  open: boolean;
  initialKeys: ByokApiKeys;
  onClose: () => void;
  onSave: (keys: ByokApiKeys) => void;
}

export function ApiKeysModal({
  open,
  initialKeys,
  onClose,
  onSave,
}: ApiKeysModalProps) {
  const [gemini, setGemini] = useState(initialKeys.gemini ?? "");
  const [openai, setOpenai] = useState(initialKeys.openai ?? "");
  const [anthropic, setAnthropic] = useState(initialKeys.anthropic ?? "");
  const [showValues, setShowValues] = useState(false);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ gemini, openai, anthropic });
    onClose();
  };

  const handleClear = () => {
    setGemini("");
    setOpenai("");
    setAnthropic("");
    onSave({});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
            <h2
              id="byok-modal-title"
              className="text-base font-semibold text-zinc-950 dark:text-zinc-50"
            >
              API Keys (Optional)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API keys modal"
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            Keys are stored only in your browser&apos;s{" "}
            <code className="font-mono">localStorage</code> and forwarded per
            request for cloud optimization or exact SDK token counting. They are
            never persisted on the server.
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="byok-gemini"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Google Gemini API Key{" "}
              <span className="font-mono text-[11px] text-zinc-400">
                (gemini-3.5-flash-lite)
              </span>
            </label>
            <input
              id="byok-gemini"
              type={showValues ? "text" : "password"}
              value={gemini}
              onChange={(e) => setGemini(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600"
            />
          </div>

          <div>
            <label
              htmlFor="byok-openai"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              OpenAI API Key{" "}
              <span className="font-mono text-[11px] text-zinc-400">
                (gpt-6-luna / gpt-4o-mini)
              </span>
            </label>
            <input
              id="byok-openai"
              type={showValues ? "text" : "password"}
              value={openai}
              onChange={(e) => setOpenai(e.target.value)}
              placeholder="sk-..."
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600"
            />
          </div>

          <div>
            <label
              htmlFor="byok-anthropic"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Anthropic API Key{" "}
              <span className="font-mono text-[11px] text-zinc-400">
                (claude-haiku-5-5)
              </span>
            </label>
            <input
              id="byok-anthropic"
              type={showValues ? "text" : "password"}
              value={anthropic}
              onChange={(e) => setAnthropic(e.target.value)}
              placeholder="sk-ant-..."
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowValues((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {showValues ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide keys
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Show keys
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </button>
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Save keys
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
