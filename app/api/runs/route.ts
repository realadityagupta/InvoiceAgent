import { z } from "zod";
import { and, eq, gte, ne, sum } from "drizzle-orm";
import {
  convertToModelMessages, createIdGenerator, createUIMessageStreamResponse, toUIMessageStream, validateUIMessages, generateId, type UIMessage,
} from "ai";
import { db, schema as s } from "@/lib/db";
import { getUser } from "@/lib/auth/user";
import { connectInvoiceTools } from "@/lib/agent/mcp-client";
import { createInvoiceAgent } from "@/lib/agent/agent";
import { runPrompt } from "@/lib/agent/prompt";
import { REASONING_MODEL_ID, costUsd } from "@/lib/agent/models";
import { AGENT_CONFIG, DEMO_LIMITS as L } from "@/lib/config";
import { DAY, clientIp, takeToken } from "@/lib/rate-limit";
import { applyApproval } from "@/lib/agent/approval";
import { getRun, createRun, finishRun, logStep, addUsage } from "@/lib/agent/runs";
import { context, isSpanContextValid, trace } from "@opentelemetry/api";
import { startObservation } from "@langfuse/tracing";
import { flushTraces } from "@/lib/telemetry";

export const maxDuration = 300;

const Body = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/), // run id = chat id
  invoiceId: z.number().int().positive().optional(), // first request only
  message: z.unknown().optional(), // continuation: the assistant message carrying the approval response
});

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Limits on starting a check: per account, per network address, and for the whole site per day. */
async function runLimitError(userId: string): Promise<string | null> {
  const since = new Date(Date.now() - DAY);
  const [spent] = await db.select({ usd: sum(s.agentRuns.costUsd) }).from(s.agentRuns).where(gte(s.agentRuns.createdAt, since));
  if (Number(spent?.usd ?? 0) >= L.dailyUsdCap) return "The demo has used today's budget. Please come back tomorrow.";
  return takeToken("run", [
    { key: `u:${userId}`, max: L.runsPerSession, windowMs: DAY, message: `You've used your ${L.runsPerSession} checks for today. Please come back tomorrow.` },
    { key: `ip:${await clientIp()}`, max: L.runsPerIpPerDay, windowMs: DAY, message: "Too many checks from your network today. Please come back tomorrow." },
    { key: "global", max: L.runsPerDay, windowMs: DAY, message: "The demo has reached today's limit of checks. Please come back tomorrow." },
  ]);
}

/**
 * Marks the bill as being checked in one atomic step, so two starts at once can't both win.
 * If it's busy with this account's own check (typically one they just pressed Stop on), waits
 * up to ~3s for that check's cleanup to finish instead of refusing straight away.
 */
async function claimInvoice(invoiceId: number, userId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const claimed = await db
      .update(s.invoices)
      .set({ status: "processing" })
      .where(and(eq(s.invoices.id, invoiceId), ne(s.invoices.status, "processing"), ne(s.invoices.status, "paid")))
      .returning({ id: s.invoices.id });
    if (claimed.length) return true;
    const own = await db.query.agentRuns.findFirst({
      where: and(eq(s.agentRuns.invoiceId, invoiceId), eq(s.agentRuns.status, "running"), eq(s.agentRuns.userId, userId)),
    });
    if (!own) return false; // someone else is checking it
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

/**
 * Only our own pages may call this. Requiring JSON forces a CORS preflight for cross-site fetches,
 * and the Origin / Sec-Fetch-Site checks refuse cross-site requests outright (browsers set both;
 * scripts like curl send neither and are covered by the rate limits instead).
 */
function crossSiteError(req: Request): string | null {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return "JSON only";
  if (req.headers.get("sec-fetch-site") === "cross-site") return "Cross-site request refused";
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const allowed = [new URL(req.url).origin, process.env.APP_URL && new URL(process.env.APP_URL).origin].filter(Boolean);
  return allowed.includes(origin) ? null : "Cross-site request refused";
}

export async function POST(req: Request) {
  const blocked = crossSiteError(req);
  if (blocked) return fail(blocked === "JSON only" ? 415 : 403, blocked);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid request");
  const { id, invoiceId, message } = parsed.data;
  const user = await getUser();
  if (!user) return fail(401, "Please sign in to check bills");

  const run = await getRun(id);
  let uiMessages: UIMessage[];
  let runInvoiceId: number;

  if (!run) {
    // New run. The prompt is built on the server: the client only chooses which invoice.
    if (!invoiceId) return fail(400, "invoiceId is required to start a run");
    const invoice = await db.query.invoices.findFirst({ where: and(eq(s.invoices.id, invoiceId), eq(s.invoices.userId, user.id)) });
    if (!invoice) return fail(404, "Invoice not found");
    if (invoice.status === "paid") return fail(409, "This bill is already paid.");
    if (!(await claimInvoice(invoiceId, user.id))) return fail(409, "This bill is already being checked");
    const limited = await runLimitError(user.id);
    if (limited) {
      // Hand the claim back: the bill goes back to how it was.
      await db.update(s.invoices).set({ status: invoice.status }).where(eq(s.invoices.id, invoiceId));
      return fail(429, limited);
    }
    await createRun(id, invoiceId, user.id);
    runInvoiceId = invoiceId;
    uiMessages = [{ id: generateId(), role: "user", parts: [{ type: "text", text: runPrompt(invoiceId) }] }];
  } else {
    // Continuation after a human approval decision. Only the last assistant message may change;
    // everything before it comes from our database, not from the client.
    if (run.userId !== user.id) return fail(403, "This run belongs to another account");
    if (run.status !== "awaiting_approval") return fail(409, `Run is ${run.status}, not awaiting approval`);
    const previous = run.messages as UIMessage[];
    const last = previous.at(-1);
    if (!last || (message as { id?: unknown } | undefined)?.id !== last.id) {
      return fail(400, "Expected the pending assistant message with an approval response");
    }
    const answered = applyApproval(last, message);
    if (!answered) return fail(400, "Expected an approve or reject answer");
    runInvoiceId = run.invoiceId;
    uiMessages = [...previous.slice(0, -1), answered];
    // Conditional, so two answers sent at once (double click, two tabs) cannot both resume the run.
    const resumed = await db
      .update(s.agentRuns)
      .set({ status: "running", updatedAt: new Date() })
      .where(and(eq(s.agentRuns.id, id), eq(s.agentRuns.status, "awaiting_approval")))
      .returning({ id: s.agentRuns.id });
    if (!resumed.length) return fail(409, "This approval was already answered");
  }

  let mcp: Awaited<ReturnType<typeof connectInvoiceTools>>;
  try {
    mcp = await connectInvoiceTools(new URL(req.url).origin, user.id);
  } catch (e) {
    // Full detail goes to the server log only; the saved message is shown to every visitor of this bill.
    console.error("tool server unavailable", e);
    await finishRun(id, runInvoiceId, uiMessages, { kind: "error", message: "The checking tools didn't respond. Press Retry." });
    return fail(503, "Tool server unavailable, please retry");
  }

  const agent = createInvoiceAgent(mcp.tools);
  const validated = await validateUIMessages({ messages: uiMessages, tools: mcp.tools });
  let stepCount = 0;
  let streamError: string | null = null;

  const modelMessages = await convertToModelMessages(validated);
  // One trace per request: every model call and tool run below nests under this observation, and
  // its id is saved on the run, so a run can be found in Langfuse. A no-op when tracing is off.
  const runTrace = startObservation("invoice-check", { input: { runId: id, invoiceId: runInvoiceId } }, { asType: "agent" });
  if (isSpanContextValid(runTrace.otelSpan.spanContext())) {
    await db.update(s.agentRuns).set({ traceId: runTrace.traceId }).where(eq(s.agentRuns.id, id));
  }

  const result = await context.with(trace.setSpan(context.active(), runTrace.otelSpan), () => agent.stream({
    messages: modelMessages,
    abortSignal: req.signal, // the UI's Stop button aborts the request, which stops the agent
    onToolExecutionEnd: async ({ toolCall, toolExecutionMs, toolOutput }) => {
      await logStep(id, {
        stepNumber: stepCount,
        toolName: toolCall.toolName,
        input: toolCall.input,
        output: toolOutput,
        latencyMs: Math.round(toolExecutionMs),
      });
    },
    onStepEnd: async ({ usage }) => {
      stepCount++;
      await addUsage(id, usage.inputTokens ?? 0, usage.outputTokens ?? 0, costUsd(REASONING_MODEL_ID, usage.inputTokens, usage.outputTokens));
    },
  }));

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: validated,
      // Server-generated ids, so the client's copy of the pending message matches the stored one on resume.
      generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }),
      onError: (e) => {
        console.error("agent error", e);
        // The raw error (provider, model, hosts) stays in the server log above; visitors get a plain message.
        streamError ??= "The AI service had a problem. Press Retry.";
        return "The agent hit an error. Your progress is saved; press Retry.";
      },
      onEnd: async ({ messages, isAborted }) => {
        try {
          if (isAborted || req.signal.aborted) { // Stop button or closed tab
            await finishRun(id, runInvoiceId, messages, { kind: "aborted" });
          } else if (streamError) {
            await finishRun(id, runInvoiceId, messages, { kind: "error", message: streamError });
          } else {
            await finishRun(id, runInvoiceId, messages, { kind: "done", hitStepLimit: stepCount >= AGENT_CONFIG.maxSteps });
          }
        } finally {
          try {
            await mcp.client.close();
          } finally {
            runTrace.end();
            await flushTraces();
          }
        }
      },
    }),
  });
}
