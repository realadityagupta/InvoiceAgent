import { z } from "zod";
import { eq, gte, sum } from "drizzle-orm";
import {
  convertToModelMessages, createIdGenerator, createUIMessageStreamResponse, toUIMessageStream, validateUIMessages, generateId, type UIMessage,
} from "ai";
import { db, schema as s } from "@/lib/db";
import { getSessionId } from "@/lib/session";
import { connectInvoiceTools } from "@/lib/agent/mcp-client";
import { createInvoiceAgent } from "@/lib/agent/agent";
import { runPrompt } from "@/lib/agent/prompt";
import { REASONING_MODEL_ID, costUsd } from "@/lib/agent/models";
import { AGENT_CONFIG, DEMO_LIMITS as L } from "@/lib/config";
import { DAY, clientIp, takeToken } from "@/lib/rate-limit";
import { applyApproval } from "@/lib/agent/approval";
import { getRun, createRun, finishRun, logStep, addUsage } from "@/lib/agent/runs";

export const maxDuration = 300;

const Body = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/), // run id = chat id
  invoiceId: z.number().int().positive().optional(), // first request only
  message: z.unknown().optional(), // continuation: the assistant message carrying the approval response
});

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Limits on starting a check: per visitor, per network address, and for the whole site per day. */
async function runLimitError(sessionId: string): Promise<string | null> {
  const since = new Date(Date.now() - DAY);
  const [spent] = await db.select({ usd: sum(s.agentRuns.costUsd) }).from(s.agentRuns).where(gte(s.agentRuns.createdAt, since));
  if (Number(spent?.usd ?? 0) >= L.dailyUsdCap) return "The demo has used today's budget. Please come back tomorrow.";
  return takeToken("run", [
    { key: `s:${sessionId}`, max: L.runsPerSession, windowMs: DAY, message: `You've used your ${L.runsPerSession} checks for today. Please come back tomorrow.` },
    { key: `ip:${await clientIp()}`, max: L.runsPerIpPerDay, windowMs: DAY, message: "Too many checks from your network today. Please come back tomorrow." },
    { key: "global", max: L.runsPerDay, windowMs: DAY, message: "The demo has reached today's limit of checks. Please come back tomorrow." },
  ]);
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid request");
  const { id, invoiceId, message } = parsed.data;
  const sessionId = await getSessionId();

  const run = await getRun(id);
  let uiMessages: UIMessage[];
  let runInvoiceId: number;

  if (!run) {
    // New run. The prompt is built on the server: the client only chooses which invoice.
    if (!invoiceId) return fail(400, "invoiceId is required to start a run");
    const invoice = await db.query.invoices.findFirst({ where: eq(s.invoices.id, invoiceId) });
    if (!invoice) return fail(404, "Invoice not found");
    if (invoice.status === "processing") return fail(409, "This bill is already being checked");
    const limited = await runLimitError(sessionId);
    if (limited) return fail(429, limited);
    await createRun(id, invoiceId, sessionId);
    runInvoiceId = invoiceId;
    uiMessages = [{ id: generateId(), role: "user", parts: [{ type: "text", text: runPrompt(invoiceId) }] }];
  } else {
    // Continuation after a human approval decision. Only the last assistant message may change;
    // everything before it comes from our database, not from the client.
    if (run.sessionId !== sessionId) return fail(403, "This run belongs to another demo session");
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
    await db.update(s.agentRuns).set({ status: "running", updatedAt: new Date() }).where(eq(s.agentRuns.id, id));
  }

  let mcp: Awaited<ReturnType<typeof connectInvoiceTools>>;
  try {
    mcp = await connectInvoiceTools(new URL(req.url).origin);
  } catch (e) {
    await finishRun(id, runInvoiceId, uiMessages, { kind: "error", message: `Tool server unavailable: ${(e as Error).message}` });
    return fail(503, "Tool server unavailable, please retry");
  }

  const agent = createInvoiceAgent(mcp.tools);
  const validated = await validateUIMessages({ messages: uiMessages, tools: mcp.tools });
  let stepCount = 0;
  let streamError: string | null = null;

  const result = await agent.stream({
    messages: await convertToModelMessages(validated),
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
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: validated,
      // Server-generated ids, so the client's copy of the pending message matches the stored one on resume.
      generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }),
      onError: (e) => {
        console.error("agent error", e);
        streamError ??= e instanceof Error ? e.message : String(e); // keep the first, real error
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
          await mcp.client.close();
        }
      },
    }),
  });
}
