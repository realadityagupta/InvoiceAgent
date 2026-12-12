// Persistence for agent runs: the server's stored messages are the source of truth.
import { eq, sql } from "drizzle-orm";
import type { UIMessage } from "ai";
import { db, schema as s } from "../db";
import { enforceDecision, DecisionSchema, type Decision } from "./decision";
import type { ToolOutput } from "../tools/schemas";

export const getRun = (id: string) => db.query.agentRuns.findFirst({ where: eq(s.agentRuns.id, id) });

export async function createRun(id: string, invoiceId: number, userId: string) {
  await db.insert(s.agentRuns).values({ id, invoiceId, userId, status: "running" });
  await db.update(s.invoices).set({ status: "processing" }).where(eq(s.invoices.id, invoiceId));
  await db.insert(s.auditLog).values({ userId, runId: id, invoiceId, actor: "human", action: "run_started" });
}

export async function logStep(runId: string, step: { stepNumber: number; toolName: string; input: unknown; output: unknown; latencyMs: number }) {
  await db.insert(s.agentSteps).values({ runId, ...step });
}

export async function addUsage(runId: string, inputTokens: number, outputTokens: number, costUsd: number) {
  await db
    .update(s.agentRuns)
    .set({
      inputTokens: sql`${s.agentRuns.inputTokens} + ${inputTokens}`,
      outputTokens: sql`${s.agentRuns.outputTokens} + ${outputTokens}`,
      costUsd: sql`${s.agentRuns.costUsd} + ${costUsd}`,
    })
    .where(eq(s.agentRuns.id, runId));
}

type ToolPart = { type: string; state?: string; input?: unknown; approval?: { approved?: boolean; reason?: string } };
const toolParts = (messages: UIMessage[]) => messages.flatMap((m) => m.parts as ToolPart[]).filter((p) => p.type.startsWith("tool-"));

async function decisionFromFacts(invoiceId: number, invoiceStatus: string, match: ToolOutput<"three_way_match"> | null): Promise<Decision> {
  const drafted = await db.query.clarifications.findFirst({ where: eq(s.clarifications.invoiceId, invoiceId) });
  const discrepancies = match?.discrepancies ?? [];
  const status = invoiceStatus === "approved" ? "approved" : drafted ? "clarification_requested" : "flagged";
  return {
    status,
    summary: status === "approved" ? "All checks passed and payment was approved." : `Flagged with ${discrepancies.length} discrepancy(ies).`,
    reasons: discrepancies.map((d) => d.message).concat("Decision assembled from recorded tool results (agent did not submit one)."),
    discrepancies,
    confidence: 0.7,
    recommendedAction: status === "approved" ? "Release payment" : drafted ? "Wait for the vendor's reply" : "Review in AP queue",
  };
}

export type RunEnd =
  | { kind: "aborted" }
  | { kind: "error"; message: string }
  | { kind: "done"; hitStepLimit: boolean };

/** Works out the final run status from what actually happened, then saves it. */
export async function finishRun(runId: string, invoiceId: number, messages: UIMessage[], end: RunEnd) {
  const parts = toolParts(messages);
  const awaiting = parts.some((p) => p.type === "tool-approve_payment" && p.state === "approval-requested");
  const denied = parts.find((p) => p.type === "tool-approve_payment" && p.approval?.approved === false);

  const invoice = await db.query.invoices.findFirst({ where: eq(s.invoices.id, invoiceId) });
  if (!invoice) throw new Error(`finishRun: invoice ${invoiceId} not found`);
  const userId = invoice.userId;
  let status: string;
  let decision: Decision | null = null;
  let invoiceStatus: string | null = null;
  let errorMessage: string | null = end.kind === "error" ? end.message : null;

  if (end.kind === "aborted") status = "stopped";
  else if (end.kind === "error") status = "failed";
  else if (awaiting) {
    status = "awaiting_approval";
    invoiceStatus = "awaiting_approval";
  } else {
    // The final answer is the input of the last submit_decision call.
    const submitted = parts.findLast((p) => p.type === "tool-submit_decision")?.input;
    const parsed = DecisionSchema.safeParse(submitted);
    if (parsed.success) {
      const match = invoice?.matchResult as ToolOutput<"three_way_match"> | null;
      decision = enforceDecision(parsed.data, {
        matchDiscrepancies: match?.discrepancies ?? null,
        paymentApproved: invoice?.status === "approved",
        containsInstructions: !!invoice?.containsInstructions,
      });
      if (denied) decision = { ...decision, status: "held" };
      status = "completed";
      invoiceStatus = decision.status;
    } else if (invoice?.status === "flagged" || invoice?.status === "approved") {
      // Safety net: the model finished its actions but skipped submit_decision.
      // Build the decision from recorded facts so the run never ends without one.
      decision = await decisionFromFacts(invoiceId, invoice.status, invoice.matchResult as ToolOutput<"three_way_match"> | null);
      if (denied) decision = { ...decision, status: "held" };
      status = "completed";
      invoiceStatus = decision.status;
    } else {
      status = end.hitStepLimit ? "step_limit" : "failed";
      if (!end.hitStepLimit) errorMessage = "The agent stopped without submitting a decision. Press Retry.";
    }
  }

  if (denied) {
    await db.insert(s.approvals).values({
      invoiceId, runId, amountCents: invoice?.totalCents ?? 0, decision: "rejected", reason: denied.approval?.reason ?? null,
    });
    await db.insert(s.auditLog).values({ userId, runId, invoiceId, actor: "human", action: "payment_rejected", details: { reason: denied.approval?.reason } });
    invoiceStatus = "held";
  }

  // A run that ends without a decision must not leave the invoice looking "in progress" forever.
  // The same goes for a bill left on "Needs your approval" when the check failed after the approval was given.
  if (!invoiceStatus && (invoice?.status === "processing" || invoice?.status === "awaiting_approval")) {
    invoiceStatus = status === "stopped" ? "new" : "failed";
  }

  await db
    .update(s.agentRuns)
    .set({ status, messages, decision, error: errorMessage, updatedAt: new Date() })
    .where(eq(s.agentRuns.id, runId));
  // Don't overwrite a final invoice status (approved/flagged) set by a tool with a weaker one.
  if (invoiceStatus && invoice?.status !== "approved" && invoice?.status !== "paid") {
    await db.update(s.invoices).set({ status: invoiceStatus }).where(eq(s.invoices.id, invoiceId));
  }
  await db.insert(s.auditLog).values({ userId, runId, invoiceId, actor: "system", action: `run_${status}`, details: decision ? { decision: decision.status } : null });
}
