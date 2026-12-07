# Prompt Optimizer

Next.js App Router web app for counting prompt tokens, estimating input costs, and rewriting prompts for clarity and token efficiency across OpenAI, Anthropic, and Google models. Runs publicly with zero required server API keys.

## Features

- **Model Selector**: Switch between 9 target models across OpenAI, Anthropic, and Google with context window and per-1M token pricing metadata.
- **Live Token & Cost Counter**:
  - Instant client-side counting for OpenAI models via `js-tiktoken` (`o200k_base`).
  - Debounced `/api/count-tokens` endpoint using `@anthropic-ai/sdk` (`messages.countTokens`) and `@google/genai` (`models.countTokens`), with an explicit `Exact` vs `Estimated` badge and a `ceil(chars / 4)` fallback when keys are absent.
  - Context window usage bar and estimated input cost per call.
- **Tiered Prompt Optimizer (Zero-Server-Cost Ready)**:
  1. **Chrome Built-in AI**: Uses the browser's `LanguageModel` / Prompt API directly with zero download when available.
  2. **Hugging Face Browser AI (Opt-in)**: Runs quantized `onnx-community/Qwen2.5-0.5B-Instruct` (`q4`, WebGPU with WASM fallback) inside a dedicated Web Worker with progress tracking and browser caching.
  3. **Optional BYOK / Cloud AI**: Users can optionally save their own Gemini, OpenAI, or Anthropic keys in `localStorage` (forwarded per request, never persisted on the server). Cloud optimization decouples the target model from the optimizer model and pins dedicated low-cost models (`gemini-3.5-flash-lite` -> `gpt-6-luna` / `gpt-4o-mini` -> `claude-haiku-5-5`).
  4. **Local Heuristic (`heuristic-v1`)**: Instant deterministic rewrite that strips filler, collapses verbose phrasing, tightens multi-sentence requests, and formats multi-step instructions.
- **Diff & Metrics**: Clarity/efficiency score (1–10), 3–4 actionable suggestions, apples-to-apples before/after token & cost delta, word-level inline diff, and **Use as Input**.
- **Light / Dark Workspace**: System-aware theme toggle persisted in `localStorage`.

## Quick Start

```bash
git clone https://github.com/austinhttps/promptoptimizer.git
cd promptoptimizer
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To optionally configure server-side keys, copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

## Environment Variables (Optional)

| Variable | Used For |
| --- | --- |
| `GEMINI_API_KEY` | Exact Gemini token counts + `gemini-3.5-flash-lite` optimization |
| `OPENAI_API_KEY` | `gpt-6-luna` (fallback `gpt-4o-mini`) optimization |
| `ANTHROPIC_API_KEY` | Exact Claude token counts + `claude-haiku-5-5` optimization |

## Supported Target Models

| Provider | Model | ID | Context Window | Input Cost / 1M |
| --- | --- | --- | --- | --- |
| OpenAI | GPT-6.2 Astra | `gpt-6.2-astra` | 256,000 | $2.50 |
| OpenAI | GPT-6.2 Sol | `gpt-6.2-sol` | 256,000 | $0.30 |
| OpenAI | GPT-6 Luna | `gpt-6-luna` | 200,000 | $0.10 |
| Anthropic | Claude 5.5 Sonnet | `claude-sonnet-5-5` | 200,000 | $3.00 |
| Anthropic | Claude 5.5 Opus | `claude-opus-5-5` | 200,000 | $15.00 |
| Anthropic | Claude 5.5 Haiku | `claude-haiku-5-5` | 200,000 | $0.80 |
| Google | Gemini 4 Carbon | `gemini-4-carbon` | 1,048,576 | $1.25 |
| Google | Gemini 3.8 Flash | `gemini-3.8-flash` | 1,048,576 | $0.30 |
| Google | Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` | 1,048,576 | $0.10 |

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── count-tokens/route.ts   # Anthropic & Gemini SDK token counting + BYOK/fallback
│   │   └── optimize/route.ts       # Low-cost cloud routing + BYOK + heuristic fallback
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ApiKeysModal.tsx            # Optional browser-local BYOK key manager
│   ├── ModelSelector.tsx
│   ├── OptimizationPanel.tsx
│   ├── PromptDiffView.tsx
│   ├── PromptWorkbench.tsx
│   ├── ThemeToggle.tsx
│   └── TokenMetricsCard.tsx
├── lib/
│   ├── byok.ts                     # localStorage BYOK helpers
│   ├── chrome-ai.ts                # Browser LanguageModel / Prompt API wrapper
│   ├── hf-browser.ts               # Web Worker client for Hugging Face browser AI
│   ├── models.ts                   # Target model catalog & cost helpers
│   ├── optimizer-shared.ts         # Shared types, system prompt, JSON parser & heuristic-v1
│   ├── optimizer.ts                # Decoupled low-cost cloud routing
│   └── tokenizer.ts                # js-tiktoken (o200k_base) + fallback estimator
└── workers/
    └── hf-optimizer.worker.ts      # Qwen2.5-0.5B-Instruct (q4, WebGPU/WASM) worker
```

## License

[MIT](LICENSE)
