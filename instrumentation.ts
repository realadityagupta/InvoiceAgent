// Runs once when a Next.js server starts. Tracing needs Node APIs, so skip the edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startTracing } = await import("./lib/telemetry");
  startTracing();
}
