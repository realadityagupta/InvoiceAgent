// Model routing: a small, fast model for extraction and a stronger one for the agent's reasoning.
// The provider is a config switch: the rest of the app only sees AI SDK model objects.
import { google } from "@ai-sdk/google";
import { anthropic } from "@ai-sdk/anthropic";
import { AGENT_CONFIG } from "../config";

const DEFAULTS = {
  google: { reasoning: "gemini-3-flash-preview", extraction: "gemini-3.1-flash-lite-preview" },
  anthropic: { reasoning: "claude-sonnet-5-5", extraction: "claude-haiku-5-5" },
};

const provider = AGENT_CONFIG.provider;
export const REASONING_MODEL_ID = process.env.REASONING_MODEL || DEFAULTS[provider].reasoning;
export const EXTRACTION_MODEL_ID = process.env.EXTRACTION_MODEL || DEFAULTS[provider].extraction;

const make = (id: string) => (provider === "anthropic" ? anthropic(id) : google(id));

export const reasoningModel = () => make(REASONING_MODEL_ID);

// Gemini 3 "thinks" by default; on the free tier that made each agent step take 12–120s.
// Minimal thinking keeps steps at a few seconds; the hard reasoning (the math) lives in tools anyway.
export const providerOptions =
  provider === "google" ? { google: { thinkingConfig: { thinkingLevel: "minimal" as const } } } : undefined;
export const extractionModel = () => make(EXTRACTION_MODEL_ID);

// USD per million tokens (input, output) for the demo's daily spend cap.
// Gemini free tier costs nothing, so unknown models count as $0 and only the run cap applies.
// TODO(M5): confirm Anthropic prices against the official pricing page before relying on them.
const PRICES: Record<string, [number, number]> = {
  "claude-sonnet-5-5": [3, 15],
  "claude-haiku-5-5": [1, 5],
};

export function costUsd(model: string, inputTokens = 0, outputTokens = 0) {
  const [i, o] = PRICES[model] ?? [0, 0];
  return (inputTokens * i + outputTokens * o) / 1_000_000;
}
