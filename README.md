# Prompt Optimizer

Next.js App Router web app for counting prompt tokens, estimating input costs, and rewriting prompts for clarity and token efficiency across OpenAI, Anthropic, and Google models.

## Features

- **Model Selector**: Switch between 9 models across OpenAI, Anthropic, and Google with context window and per-1M token pricing metadata.
- **Live Token & Cost Counter**:
  - Instant client-side counting for OpenAI models via `js-tiktoken` (`o200k_base`).
  - Debounced `/api/count-tokens` endpoint using `@anthropic-ai/sdk` (`messages.countTokens`) and `@google/genai` (`models.countTokens`), with an explicit `Exact` vs `Estimated` badge and a `ceil(chars / 4)` fallback when keys are absent.
  - Context window usage bar and estimated input cost per call.
- **AI Prompt Improver (`/api/optimize`)**:
  - Returns a 1–10 clarity/efficiency score, 3–4 actionable suggestions, a rewritten prompt, and an apples-to-apples before/after token savings comparison.
  - Word-level inline diff view alongside a copyable rewritten view and a one-click **Use as Input** action.
- **Light / Dark Workspace**: System-aware theme toggle persisted in `localStorage`.

## Quick Start

```bash
git clone https://github.com/austinhttps/promptoptimizer.git
cd promptoptimizer
npm install
cp .env.example .env.local
```

Add at least one API key to `.env.local`, then start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Used For |
| --- | --- |
| `GEMINI_API_KEY` | Exact Gemini token counts + Gemini prompt optimization |
| `OPENAI_API_KEY` | OpenAI prompt optimization (OpenAI token counting runs locally) |
| `ANTHROPIC_API_KEY` | Exact Claude token counts + Claude prompt optimization |

**Routing behavior**:
- `/api/count-tokens` falls back to `ceil(chars / 4)` if the selected provider's key is missing.
- `/api/optimize` tries the selected model's provider first, then falls back to any other configured key (`google` -> `openai` -> `anthropic`). If no keys are set, it returns HTTP `400` with setup instructions.

## Supported Models

| Provider | Model | ID | Context Window | Input Cost / 1M |
| --- | --- | --- | --- | --- |
| OpenAI | GPT-4o | `gpt-4o` | 128,000 | $2.50 |
| OpenAI | GPT-4o mini | `gpt-4o-mini` | 128,000 | $0.15 |
| OpenAI | o3-mini | `o3-mini` | 200,000 | $1.10 |
| Anthropic | Claude Sonnet 4 | `claude-sonnet-4-20250514` | 200,000 | $3.00 |
| Anthropic | Claude Opus 4 | `claude-opus-4-20250514` | 200,000 | $15.00 |
| Anthropic | Claude 3.5 Haiku | `claude-3-5-haiku-latest` | 200,000 | $0.80 |
| Google | Gemini 2.5 Pro | `gemini-2.5-pro` | 1,048,576 | $1.25 |
| Google | Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` | 1,048,576 | $0.10 |
| Google | Gemini 2.0 Flash | `gemini-2.0-flash` | 1,048,576 | $0.10 |

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── count-tokens/route.ts   # Anthropic & Gemini SDK token counting + fallback
│   │   └── optimize/route.ts       # Multi-provider structured prompt optimization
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
    ├── optimizer.ts                # Provider routing & JSON schema normalization
    └── tokenizer.ts                # js-tiktoken (o200k_base) + fallback estimator
```

## License

[MIT](LICENSE)
