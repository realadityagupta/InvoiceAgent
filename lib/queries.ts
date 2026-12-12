// Queries used by server components and the inbox poller. Every one takes the signed-in user's id:
// each account only ever sees its own bills and history.
import { and, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { connection } from "next/server";
import { db, schema as s } from "./db";
import { parseInvoiceText } from "./invoice-text";
import { describeProblem } from "./ui-text";

export const HISTORIC_MARKER = "(historic record)";

export async function listInvoices(userId: string) {
  // Historic "(paid)" records exist only for duplicate detection; the inbox shows the work queue.
  return db
    .select({ id: s.invoices.id, label: s.invoices.label, status: s.invoices.status, totalCents: s.invoices.totalCents, isSample: s.invoices.isSample, createdAt: s.invoices.createdAt })
    .from(s.invoices)
    .where(and(eq(s.invoices.userId, userId), ne(s.invoices.rawText, HISTORIC_MARKER)))
    .orderBy(s.invoices.id);
}

export const getInvoice = (id: number, userId: string) =>
  db.query.invoices.findFirst({ where: and(eq(s.invoices.id, id), eq(s.invoices.userId, userId)) });

export async function getLatestRun(invoiceId: number) {
  const [run] = await db.select().from(s.agentRuns).where(eq(s.agentRuns.invoiceId, invoiceId)).orderBy(desc(s.agentRuns.createdAt)).limit(1);
  return run ?? null;
}

export async function listAudit(userId: string, limit = 200) {
  return db.select().from(s.auditLog).where(eq(s.auditLog.userId, userId)).orderBy(desc(s.auditLog.createdAt)).limit(limit);
}

// A run can't outlive the route's 300s limit; anything still "running" after this died (crash, closed tab).
const STALE_MS = 6 * 60 * 1000;

/** Marks dead runs as failed and frees any invoice left stuck on "Checking…". */
export async function reapStaleRuns() {
  await connection(); // reads the clock: must run per request, never during prerender
  const cutoff = new Date(Date.now() - STALE_MS);
  await db
    .update(s.agentRuns)
    .set({ status: "failed", error: "The check stopped responding.", updatedAt: new Date() })
    .where(and(eq(s.agentRuns.status, "running"), lt(s.agentRuns.updatedAt, cutoff)));
  await db
    .update(s.invoices)
    .set({ status: "failed" })
    .where(and(
      eq(s.invoices.status, "processing"),
      sql`not exists (select 1 from ${s.agentRuns} where ${s.agentRuns.invoiceId} = ${s.invoices.id} and ${s.agentRuns.status} = 'running')`,
    ));
}

export type InboxItem = Awaited<ReturnType<typeof listInvoices>>[number] & {
  progress: { lastTool: string | null; lastActivity: string } | null;
  /** What the last match found wrong (first problem + how many), if anything. */
  problem: { type: string; message: string; text: string; count: number } | null;
};

/** The inbox, plus live progress (last finished tool) for invoices being checked right now. */
export async function getInbox(userId: string): Promise<InboxItem[]> {
  await reapStaleRuns();
  const invoices = await listInvoices(userId);
  const busyIds = invoices.filter((i) => i.status === "processing").map((i) => i.id);
  const progress = new Map<number, InboxItem["progress"]>();
  if (busyIds.length) {
    const runs = await db
      .select({ id: s.agentRuns.id, invoiceId: s.agentRuns.invoiceId, updatedAt: s.agentRuns.updatedAt })
      .from(s.agentRuns)
      .where(and(eq(s.agentRuns.status, "running"), inArray(s.agentRuns.invoiceId, busyIds)));
    const steps = runs.length
      ? await db
          .select({ runId: s.agentSteps.runId, toolName: s.agentSteps.toolName, createdAt: s.agentSteps.createdAt })
          .from(s.agentSteps)
          .where(inArray(s.agentSteps.runId, runs.map((r) => r.id)))
          .orderBy(s.agentSteps.createdAt)
      : [];
    for (const r of runs) {
      const last = steps.filter((x) => x.runId === r.id).at(-1);
      progress.set(r.invoiceId, { lastTool: last?.toolName ?? null, lastActivity: (last?.createdAt ?? r.updatedAt).toISOString() });
    }
  }
  const matches = await db
    .select({ id: s.invoices.id, m: s.invoices.matchResult, raw: s.invoices.rawText })
    .from(s.invoices)
    .where(and(eq(s.invoices.userId, userId), ne(s.invoices.rawText, HISTORIC_MARKER)));
  const problems = new Map<number, InboxItem["problem"]>();
  for (const { id, m, raw } of matches) {
    const r = m as { discrepancies?: { type: string; message: string; sku?: string }[]; lines?: Parameters<typeof describeProblem>[2] } | null;
    const list = r?.discrepancies ?? [];
    if (!list.length) continue;
    // Item names come from the bill itself, so cards say "Steel I-beam", not "ST-BEAM-6".
    const names = Object.fromEntries((parseInvoiceText(raw)?.lines ?? []).filter((l) => l.sku).map((l) => [l.sku!, l.description]));
    problems.set(id, { type: list[0].type, message: list[0].message, text: describeProblem(list[0], names, r?.lines), count: list.length });
  }
  return invoices.map((i) => ({ ...i, progress: progress.get(i.id) ?? null, problem: problems.get(i.id) ?? null }));
}
