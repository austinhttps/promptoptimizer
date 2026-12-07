import type { ByokApiKeys } from "@/lib/optimizer-shared";

const STORAGE_KEY = "promptoptimizer:byok-keys";

export function loadByokKeys(): ByokApiKeys {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const keys: ByokApiKeys = {};
    if (typeof parsed.gemini === "string" && parsed.gemini.trim()) {
      keys.gemini = parsed.gemini.trim();
    }
    if (typeof parsed.openai === "string" && parsed.openai.trim()) {
      keys.openai = parsed.openai.trim();
    }
    if (typeof parsed.anthropic === "string" && parsed.anthropic.trim()) {
      keys.anthropic = parsed.anthropic.trim();
    }
    return keys;
  } catch {
    return {};
  }
}

export function saveByokKeys(keys: ByokApiKeys): ByokApiKeys {
  const cleaned: ByokApiKeys = {};
  if (keys.gemini?.trim()) cleaned.gemini = keys.gemini.trim();
  if (keys.openai?.trim()) cleaned.openai = keys.openai.trim();
  if (keys.anthropic?.trim()) cleaned.anthropic = keys.anthropic.trim();

  if (typeof window !== "undefined") {
    try {
      if (Object.keys(cleaned).length === 0) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  return cleaned;
}

export function countByokKeys(keys: ByokApiKeys): number {
  return [keys.gemini, keys.openai, keys.anthropic].filter((k) =>
    Boolean(k?.trim())
  ).length;
}
