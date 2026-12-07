# Prompt Optimizer

Next.js App Router web app for counting prompt tokens, estimating input costs, and rewriting prompts for clarity and token efficiency across OpenAI, Anthropic, and Google models. Works out of the box with zero API keys.

## Features

- **Model Selector**: Switch between 9 models across OpenAI, Anthropic, and Google with context window and per-1M token pricing metadata.
- **Live Token & Cost Counter**:
  - Instant client-side counting for OpenAI models via `js-tiktoken` (`o200k_base`).
  - Debounced `/api/count-tokens` endpoint using `@anthropic-ai/sdk` (`messages.countTokens`) and `@google/genai` (`models.countTokens`), with an explicit `Exact` vs `Estimated` badge and a `ceil(chars / 4)` fallback when keys are absent.
  - Context window usage bar and estimated input cost per call.
- **AI Prompt Improver (`/api/optimize`)**:
  - Zero-config local heuristic optimizer (`heuristic-v1`) runs automatically when no API keys are configured.
  - Upgrades to cloud AI rewrites when any key is set in `.env.local`, returning a 1–10 clarity/efficiency score, 3–4 actionable suggestions, a rewritten prompt, and an apples-to-apples before/after token savings comparison.
  - Word-level inline diff view alongside a copyable rewritten view and a one-click **Use as Input** action.
- **Light / Dark Workspace**: System-aware theme toggle persisted in `localStorage`.

## Quick Start

```bash
git clone https://github.com/austinhttps/promptoptimizer.git
cd promptoptimizer
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To enable cloud AI rewrites and exact Anthropic/Gemini SDK token counting, copy `.env.example` to `.env.local` and add one or more API keys:

```bash
cp .env.example .env.local
```

## Environment Variables (Optional)

| Variable | Used For |
| --- | --- |
| `GEMINI_API_KEY` | Exact Gemini token counts + Gemini cloud prompt optimization |
| `OPENAI_API_KEY` | OpenAI cloud prompt optimization (OpenAI token counting runs locally) |
| `ANTHROPIC_API_KEY` | Exact Claude token counts + Claude cloud prompt optimization |

**Routing behavior**:
- `/api/count-tokens` falls back to `ceil(chars / 4)` if the selected provider's key is missing.
- `/api/optimize` tries the selected model's provider first, then falls back to any other configured key (`google` -> `openai` -> `anthropic`). If no keys are configured, it runs the local `heuristic-v1` optimizer and returns `200 OK`.

## Supported Models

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
│   │   ├── count-tokens/route.ts   # Anthropic & Gemini SDK token counting + fallback
│   │   └── optimize/route.ts       # Multi-provider cloud routing + local heuristic fallback
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ModelSelector.tsx
│   ├── OptimizationPanel.tsx
│   ├── PromptDiffView.tsx
│   ├── PromptWorkbench.tsx
│   ├── ThemeToggle.tsx
│   └── TokenMetricsCard.tsx
└── lib/
    ├── models.ts                   # Model catalog & cost helpers
    ├── optimizer.ts                # Cloud routing, local heuristic & JSON normalization
    └── tokenizer.ts                # js-tiktoken (o200k_base) + fallback estimator
```

## License

[MIT](LICENSE)
