// Debug helper: runs the agent directly (no UI/route) with timestamped step logs.
// Usage: npm run dev, then: npx tsx scripts/debug-agent.ts <userId> [invoiceId]
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

async function main() {
  const { connectInvoiceTools } = await import("../lib/agent/mcp-client");
  const { createInvoiceAgent } = await import("../lib/agent/agent");
  const { runPrompt } = await import("../lib/agent/prompt");
  const t0 = Date.now();
  const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
  const { client, tools } = await connectInvoiceTools("http://localhost:3000", process.argv[2]);
  try {
    const agent = createInvoiceAgent(tools);
    const r = await agent.generate({
      prompt: runPrompt(Number(process.argv[3] ?? 4)),
      abortSignal: AbortSignal.timeout(150_000),
      onStepStart: ({ stepNumber }) => log(`step ${stepNumber} start`),
      onToolExecutionStart: ({ toolCall }) => log(`  tool ${toolCall.toolName} START ${JSON.stringify(toolCall.input).slice(0, 80)}`),
      onToolExecutionEnd: ({ toolCall, toolExecutionMs }) => log(`  tool ${toolCall.toolName} ${Math.round(toolExecutionMs)}ms`),
      onStepEnd: ({ stepNumber, finishReason, usage, toolCalls, text }) =>
        log(`step ${stepNumber} end: ${finishReason}, calls=[${toolCalls.map((c) => c.toolName)}], tokens=${usage.inputTokens}/${usage.outputTokens}`, text ? `text="${text.slice(0, 100)}"` : ""),
    });
    log("finished:", r.finishReason, r.content.filter((p) => p.type === "tool-approval-request").length, "approval requests");
  } catch (e) {
    log("ERROR:", (e as Error).name, (e as Error).message.slice(0, 500));
  } finally {
    await client.close();
  }
}
main();
