// Manual end-to-end test of /api/runs, including the approval round-trip the UI will do.
// Usage: npm run dev, then: npx tsx scripts/smoke-run.ts [invoiceId] [approve|deny]
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const invoiceId = Number(process.argv[2] ?? 4);
const choice = process.argv[3] ?? "approve";
let cookie = "";
let lastClientMessage: { id: string; role: string; parts: Record<string, unknown>[] } | null = null;

async function post(body: object) {
  const res = await fetch(`${BASE}/api/runs`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150_000),
  });
  cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const text = await res.text();
  // Rebuild the assistant message from the stream exactly like useChat does in the browser.
  const { readUIMessageStream, parseJsonEventStream, uiMessageChunkSchema } = await import("ai");
  const chunks = parseJsonEventStream({ stream: new Response(text).body!, schema: uiMessageChunkSchema }).pipeThrough(
    new TransformStream({ transform(r, c) { if (r.success) c.enqueue(r.value); } }),
  );
  for await (const m of readUIMessageStream({ stream: chunks as never, message: (body as { message?: never }).message })) lastClientMessage = m as never;
  for (const line of text.split("\n")) {
    if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
    const e = JSON.parse(line.slice(6));
    if (e.type === "tool-input-available") console.log(`  → ${e.toolName}(${JSON.stringify(e.input).slice(0, 120)})`);
    else if (e.type === "tool-output-available") console.log(`  ← ${JSON.stringify(e.output).slice(0, 160)}`);
    else if (e.type === "tool-output-error") console.log(`  ✗ ${e.errorText}`);
    else if (e.type === "tool-approval-request") console.log(`  ⏸ approval requested (${e.approvalId})`);
    else if (e.type === "error") console.log(`  ERROR ${e.errorText}`);
  }
}

async function main() {
  const { db, schema } = await import("../lib/db");
  const { eq } = await import("drizzle-orm");
  const id = `smoke_${Date.now()}`;

  console.log(`Run ${id} on invoice ${invoiceId}`);
  await post({ id, invoiceId });

  let run = await db.query.agentRuns.findFirst({ where: eq(schema.agentRuns.id, id) });
  console.log("status:", run?.status);

  if (run?.status === "awaiting_approval" && choice !== "none") {
    // Do what useChat's addToolApprovalResponse does: mark the pending approval as answered.
    // Use the client-side copy (built from the stream), not the DB copy, to catch id mismatches.
    const last = structuredClone(lastClientMessage!);
    console.log("client message id:", last.id, "| stored id:", (run.messages as { id: string }[]).at(-1)?.id);
    for (const p of last.parts) {
      if (p.state === "approval-requested") {
        p.state = "approval-responded";
        p.approval = { ...(p.approval as object), approved: choice === "approve", reason: choice === "approve" ? undefined : "Need PO owner sign-off" };
      }
    }
    console.log(`Human: ${choice}`);
    await post({ id, message: last });
    run = await db.query.agentRuns.findFirst({ where: eq(schema.agentRuns.id, id) });
    console.log("status:", run?.status);
  }

  const inv = await db.query.invoices.findFirst({ where: eq(schema.invoices.id, invoiceId) });
  console.log("decision:", JSON.stringify(run?.decision, null, 1));
  console.log("invoice status:", inv?.status, "| tokens:", run?.inputTokens, "/", run?.outputTokens);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
