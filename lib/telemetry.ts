// Langfuse tracing for every AI SDK call: agent steps, reading bills and reading order files.
// Started once from instrumentation.ts. Off when the Langfuse keys are not set, so the app runs
// unchanged without them.
import { registerTelemetry } from "ai";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { LangfuseVercelAiSdkIntegration } from "@langfuse/vercel-ai-sdk";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";

// Kept on globalThis: instrumentation.ts and the route handlers are bundled separately and would
// otherwise each get their own copy of this module.
const g = globalThis as typeof globalThis & { __langfuseProcessor?: LangfuseSpanProcessor };

export function startTracing() {
  if (g.__langfuseProcessor || !process.env.LANGFUSE_PUBLIC_KEY || !process.env.LANGFUSE_SECRET_KEY) return;
  // On Vercel the function can be frozen right after the response ends, so send spans as they finish.
  const processor = new LangfuseSpanProcessor({ exportMode: process.env.VERCEL ? "immediate" : "batched" });
  new NodeTracerProvider({ spanProcessors: [processor] }).register();
  registerTelemetry(new LangfuseVercelAiSdkIntegration());
  g.__langfuseProcessor = processor;
}

/** Sends any spans still waiting. Call before a serverless response finishes; never throws. */
export async function flushTraces() {
  try {
    await g.__langfuseProcessor?.forceFlush();
  } catch (e) {
    console.error("langfuse flush failed", e);
  }
}
