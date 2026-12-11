// Model routing: a small, fast model for extraction and a stronger one for the agent's reasoning.
// The provider is a config switch; the rest of the app only sees AI SDK model objects.
// Default: Groq free tier (fast), with automatic fallback to Gemini free tier on errors such as 429.
import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";
import { groq } from "@ai-sdk/groq";
import { google } from "@ai-sdk/google";
import { anthropic } from "@ai-sdk/anthropic";

type Provider = "groq" | "google" | "anthropic";

const DEFAULTS: Record<Provider, { reasoning: string; extraction: string }> = {
  groq: { reasoning: "openai/gpt-oss-120b", extraction: "openai/gpt-oss-20b" },
  google: { reasoning: "gemini-3-flash-preview", extraction: "gemini-3.1-flash-lite-preview" },
  anthropic: { reasoning: "claude-sonnet-5-5", extraction: "claude-haiku-5-5" },
};

const provider = (process.env.MODEL_PROVIDER || "groq") as Provider;
// Fallback is only used if its key is configured.
const fallbackProvider: Provider | null =
  provider !== "google" && process.env.GOOGLE_GENERATIVE_AI_API_KEY ? "google" : null;

export const REASONING_MODEL_ID = process.env.REASONING_MODEL || DEFAULTS[provider].reasoning;
export const EXTRACTION_MODEL_ID = process.env.EXTRACTION_MODEL || DEFAULTS[provider].extraction;

const make = (p: Provider, id: string) => (p === "anthropic" ? anthropic(id) : p === "google" ? google(id) : groq(id));

/**
 * If the primary model fails before streaming starts (rate limit, outage), retry the same
 * call once on the fallback model. Errors mid-stream are not retried: the UI shows Retry.
 */
function withFallback(primary: ReturnType<typeof make>, fallback: ReturnType<typeof make> | null) {
  if (!fallback) return primary;
  const fb = fallback;
  const middleware: LanguageModelMiddleware = {
    wrapGenerate: async ({ doGenerate, params }) => {
      try {
        return await doGenerate();
      } catch (e) {
        console.warn(`[model] primary failed, using fallback ${fb.modelId}:`, (e as Error).message);
        return fb.doGenerate(params);
      }
    },
    wrapStream: async ({ doStream, params }) => {
      try {
        return await doStream();
      } catch (e) {
        console.warn(`[model] primary failed, using fallback ${fb.modelId}:`, (e as Error).message);
        return fb.doStream(params);
      }
    },
  };
  return wrapLanguageModel({ model: primary, middleware });
}

export const reasoningModel = () =>
  withFallback(make(provider, REASONING_MODEL_ID), fallbackProvider && make(fallbackProvider, DEFAULTS[fallbackProvider].reasoning));
export const extractionModel = () =>
  withFallback(make(provider, EXTRACTION_MODEL_ID), fallbackProvider && make(fallbackProvider, DEFAULTS[fallbackProvider].extraction));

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
