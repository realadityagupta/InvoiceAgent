// Read-only queries used by server components.
import { desc, eq, ne } from "drizzle-orm";
import { db, schema as s } from "./db";

export const HISTORIC_MARKER = "(historic record)";

export async function listInvoices() {
  // Historic "(paid)" records exist only for duplicate detection; the inbox shows the work queue.
  return db
    .select({ id: s.invoices.id, label: s.invoices.label, status: s.invoices.status, totalCents: s.invoices.totalCents, isSample: s.invoices.isSample, createdAt: s.invoices.createdAt })
    .from(s.invoices)
    .where(ne(s.invoices.rawText, HISTORIC_MARKER))
    .orderBy(s.invoices.id);
}

export const getInvoice = (id: number) => db.query.invoices.findFirst({ where: eq(s.invoices.id, id) });

export async function getLatestRun(invoiceId: number) {
  const [run] = await db.select().from(s.agentRuns).where(eq(s.agentRuns.invoiceId, invoiceId)).orderBy(desc(s.agentRuns.createdAt)).limit(1);
  return run ?? null;
}

export async function listAudit(limit = 200) {
  return db.select().from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(limit);
}
