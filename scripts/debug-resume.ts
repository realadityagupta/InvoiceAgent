// Debug helper: resumes the latest awaiting_approval run directly (no route) to surface raw errors.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

async function main() {
  const { db, schema } = await import("../lib/db");
  const { desc } = await import("drizzle-orm");
  const { convertToModelMessages, validateUIMessages } = await import("ai");
  const { connectInvoiceTools } = await import("../lib/agent/mcp-client");
  const { createInvoiceAgent } = await import("../lib/agent/agent");
  const [run] = await db.select().from(schema.agentRuns).orderBy(desc(schema.agentRuns.createdAt)).limit(1);
  console.log("run", run.id, run.status);
  const msgs = structuredClone(run.messages) as { parts: Record<string, unknown>[] }[];
  for (const p of msgs.at(-1)!.parts) {
    if (p.state === "approval-requested") { p.state = "approval-responded"; p.approval = { ...(p.approval as object), approved: true }; }
  }
  const { client, tools } = await connectInvoiceTools("http://localhost:3000", run.userId);
  try {
    const agent = createInvoiceAgent(tools);
    const validated = await validateUIMessages({ messages: msgs as never, tools });
    const r = await agent.generate({ messages: await convertToModelMessages(validated) });
    console.log("ok:", r.finishReason, r.toolCalls.map((c) => c.toolName));
  } catch (e) {
    const err = e as Error & { cause?: unknown; responseBody?: string; statusCode?: number };
    console.log("ERROR", err.name, err.statusCode, err.message.slice(0, 400));
    if (err.responseBody) console.log("body:", err.responseBody.slice(0, 600));
    if (err.cause) console.log("cause:", String(err.cause).slice(0, 400));
  } finally {
    await client.close();
  }
}
main();
