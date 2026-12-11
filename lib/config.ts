// Business rules live here so a reviewer can change a tolerance in one place.
export const MATCH_CONFIG = {
  priceTolerancePct: 2, // invoice unit price may be up to ±2% off the PO price
  qtyTolerance: 0, // quantities must match exactly
  taxRate: 0.1, // flat 10% tax on all seeded vendors (USD only in v1)
  centsTolerance: 1, // allowed rounding slack on subtotal/tax/total
};

export const AGENT_CONFIG = {
  maxSteps: 12,
  toolTimeoutMs: 10_000,
  extractTimeoutMs: 25_000, // extraction is an LLM call, so it gets longer than DB tools
  toolRetries: 1,
  // "google" (free tier, default) or "anthropic". Swapping is config-only thanks to the AI SDK.
  provider: (process.env.MODEL_PROVIDER ?? "google") as "google" | "anthropic",
};

export const DEMO_LIMITS = {
  runsPerSession: Number(process.env.RUNS_PER_SESSION ?? 10),
  dailyUsdCap: Number(process.env.DAILY_USD_CAP ?? 3),
};
