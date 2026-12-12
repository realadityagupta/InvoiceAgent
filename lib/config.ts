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
  stepTimeoutMs: 45_000, // one model call; a hung free-tier request fails the step instead of the whole run
};

export const DEMO_LIMITS = {
  runsPerSession: Number(process.env.RUNS_PER_SESSION ?? 10),
  dailyUsdCap: Number(process.env.DAILY_USD_CAP ?? 3),
  // Free-tier models report $0 cost, so the USD cap alone can't stop a flood: also cap run counts.
  runsPerIpPerDay: Number(process.env.RUNS_PER_IP ?? 20),
  runsPerDay: Number(process.env.DAILY_RUN_CAP ?? 150),
  pastesPerHour: 10,
  pastesPerHourGlobal: 60,
  // Each upload of a photo or scan is a vision-model call, so uploads get their own, tighter limits.
  uploadsPerHour: 10,
  uploadsPerHourGlobal: 60,
  ordersPerHour: 30,
  resetsPerHour: 6,
  resetCooldownMs: 30_000,
};
