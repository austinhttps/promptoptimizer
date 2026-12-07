import { getEncoding, type Tiktoken } from "js-tiktoken";

export type TokenCountMethod = "exact" | "estimated";

export interface TokenCountResult {
  tokens: number;
  method: TokenCountMethod;
  reason?: string;
}

let o200kEncoder: Tiktoken | null = null;

function getO200kEncoder(): Tiktoken {
  if (!o200kEncoder) {
    o200kEncoder = getEncoding("o200k_base");
  }
  return o200kEncoder;
}

export function estimateTokensFallback(text: string): number {
  if (text.length === 0) return 0;
  return Math.ceil(text.length / 4);
}

export function countOpenAITokens(text: string): number {
  if (text.length === 0) return 0;
  return getO200kEncoder().encode(text).length;
}
