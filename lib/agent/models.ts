// Model routing: a fast, cheap model for extraction; a stronger model for the agent's reasoning.
import { anthropic } from "@ai-sdk/anthropic";
import { AGENT_CONFIG } from "../config";

export const extractionModel = () => anthropic(AGENT_CONFIG.extractionModel);
export const reasoningModel = () => anthropic(AGENT_CONFIG.reasoningModel);

// USD per million tokens (input, output), used for the demo's daily spend cap.
const PRICES: Record<string, [number, number]> = {
  [AGENT_CONFIG.reasoningModel]: [3, 15],
  [AGENT_CONFIG.extractionModel]: [1, 5],
};

export function costUsd(model: string, inputTokens = 0, outputTokens = 0) {
  const [i, o] = PRICES[model] ?? [3, 15];
  return (inputTokens * i + outputTokens * o) / 1_000_000;
}
