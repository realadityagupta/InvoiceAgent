// Model routing: a small, fast model for extraction and a stronger one for the agent's reasoning.
// The provider is a config switch; the rest of the app only sees AI SDK model objects.
// Default: Groq free tier (fast), with automatic fallback to Gemini free tier on errors such as 429.
import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";
import { groq } from "@ai-sdk/groq";
import { google } from "@ai-sdk/google";
import { anthropic } from "@ai-sdk/anthropic";

type Provider = "groq" | "google" | "anthropic";

// vision: reads uploaded photos and scanned PDFs into plain text (see lib/upload/extract.ts).
const DEFAULTS: Record<Provider, { reasoning: string; extraction: string; vision: string }> = {
  groq: { reasoning: "openai/gpt-oss-120b", extraction: "openai/gpt-oss-20b", vision: "qwen/qwen3.8-27b" },
  google: { reasoning: "gemini-3-flash-preview", extraction: "gemini-3.1-flash-lite-preview", vision: "gemini-3.1-flash-lite-preview" },
  anthropic: { reasoning: "claude-sonnet-5-5", extraction: "claude-haiku-5-5", vision: "claude-haiku-5-5" },
};

const provider = (process.env.MODEL_PROVIDER || "groq") as Provider;
// Fallback is only used if its key is configured.
const fallbackProvider: Provider | null =
  provider !== "google" && process.env.GOOGLE_GENERATIVE_AI_API_KEY ? "google" : null;

export const REASONING_MODEL_ID = process.env.REASONING_MODEL || DEFAULTS[provider].reasoning;
export const EXTRACTION_MODEL_ID = process.env.EXTRACTION_MODEL || DEFAULTS[provider].extraction;
export const VISION_MODEL_ID = process.env.VISION_MODEL || DEFAULTS[provider].vision;

const make = (p: Provider, id: string) => (p === "anthropic" ? anthropic(id) : p === "google" ? google(id) : groq(id));

// gpt-oss on Groq sometimes emits a call to a made-up tool (e.g. "commentary"), which Groq rejects
// with 400 tool_use_failed. It is random, so one retry on the same model usually fixes it.
const isToolUseFailed = (e: unknown) => String((e as { responseBody?: string }).responseBody ?? "").includes("tool_use_failed");

// Fall back on rate limits, server errors, network failures and repeated tool_use_failed; not on other bad requests.
const shouldFallBack = (e: unknown) => {
  const status = (e as { statusCode?: number }).statusCode;
  return status === undefined || status === 429 || status >= 500 || isToolUseFailed(e);
};

/**
 * If the primary model fails before streaming starts, retry once on the primary (tool_use_failed only),
 * then try the fallback model. Errors mid-stream are not retried: the UI shows Retry.
 */
function withFallback(primary: ReturnType<typeof make>, fallback: ReturnType<typeof make> | null) {
  const fb = fallback;
  async function attempt<T>(run: () => PromiseLike<T>, runFallback: (() => PromiseLike<T>) | null): Promise<T> {
    try {
      return await run();
    } catch (e) {
      if (isToolUseFailed(e)) {
        try {
          return await run();
        } catch (e2) {
          e = e2;
        }
      }
      if (!runFallback || !shouldFallBack(e)) throw e;
      console.warn(`[model] primary failed, using fallback ${fb?.modelId}:`, (e as Error).message);
      return runFallback();
    }
  }
  const middleware: LanguageModelMiddleware = {
    wrapGenerate: ({ doGenerate, params }) => attempt(doGenerate, fb && (() => fb.doGenerate(params))),
    wrapStream: ({ doStream, params }) => attempt(doStream, fb && (() => fb.doStream(params))),
  };
  return wrapLanguageModel({ model: primary, middleware });
}

export const reasoningModel = () =>
  withFallback(make(provider, REASONING_MODEL_ID), fallbackProvider && make(fallbackProvider, DEFAULTS[fallbackProvider].reasoning));
export const extractionModel = () =>
  withFallback(make(provider, EXTRACTION_MODEL_ID), fallbackProvider && make(fallbackProvider, DEFAULTS[fallbackProvider].extraction));

export const visionModel = () =>
  withFallback(make(provider, VISION_MODEL_ID), fallbackProvider && make(fallbackProvider, DEFAULTS[fallbackProvider].vision));

/** Transcription needs no reasoning at all: Qwen 3 on Groq accepts "none", which keeps it under ~1s. */
export const visionProviderOptions = {
  groq: { reasoningEffort: "none" as const },
  google: { thinkingConfig: { thinkingLevel: "minimal" as const } },
};

// Keep model-side "thinking" low: the hard reasoning (all the math) lives in deterministic tools,
// and on free tiers long thinking made each step take 12–120s. Each provider reads only its own key.
export const providerOptions = {
  groq: { reasoningEffort: "low" as const },
  google: { thinkingConfig: { thinkingLevel: "minimal" as const } },
};

// USD per million tokens (input, output) for the demo's daily spend cap.
// Free tiers (Groq, Gemini) cost nothing, so unknown models count as $0 and only the run cap applies.
// TODO(M5): confirm Anthropic prices against the official pricing page before relying on them.
const PRICES: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [3, 15],
  "claude-haiku-5-5": [1, 5],
};

export function costUsd(model: string, inputTokens = 0, outputTokens = 0) {
  const [i, o] = PRICES[model] ?? [0, 0];
  return (inputTokens * i + outputTokens * o) / 1_000_000;
}
