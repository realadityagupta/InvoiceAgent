import { eq, inArray } from "drizzle-orm";
import type { db as Db } from "./index";
import * as s from "./schema";
import {
  VENDORS, PURCHASE_ORDERS, GOODS_RECEIPTS, HISTORIC_INVOICES, SAMPLE_INVOICES,
} from "./seed-data";
import { MATCH_CONFIG } from "../config";

/** Deletes everything one account owns, children first, in one transaction. Other accounts are untouched. */
export async function clearUserData(db: typeof Db, userId: string) {
  const invoiceIds = db.select({ id: s.invoices.id }).from(s.invoices).where(eq(s.invoices.userId, userId));
  const runIds = db.select({ id: s.agentRuns.id }).from(s.agentRuns).where(eq(s.agentRuns.userId, userId));
  const grnIds = db.select({ id: s.goodsReceipts.id }).from(s.goodsReceipts).where(eq(s.goodsReceipts.userId, userId));
  const poIds = db.select({ id: s.purchaseOrders.id }).from(s.purchaseOrders).where(eq(s.purchaseOrders.userId, userId));
  await db.batch([
    db.delete(s.agentSteps).where(inArray(s.agentSteps.runId, runIds)),
    db.delete(s.approvals).where(inArray(s.approvals.invoiceId, invoiceIds)),
    db.delete(s.clarifications).where(inArray(s.clarifications.invoiceId, invoiceIds)),
    db.delete(s.agentRuns).where(eq(s.agentRuns.userId, userId)),
    db.delete(s.auditLog).where(eq(s.auditLog.userId, userId)),
    db.delete(s.invoiceLines).where(inArray(s.invoiceLines.invoiceId, invoiceIds)),
    db.delete(s.invoices).where(eq(s.invoices.userId, userId)),
    db.delete(s.grnLines).where(inArray(s.grnLines.grnId, grnIds)),
    db.delete(s.goodsReceipts).where(eq(s.goodsReceipts.userId, userId)),
    db.delete(s.poLines).where(inArray(s.poLines.poId, poIds)),
    db.delete(s.purchaseOrders).where(eq(s.purchaseOrders.userId, userId)),
    db.delete(s.vendors).where(eq(s.vendors.userId, userId)),
  ]);
}

/**
 * Wipes and re-creates the sample data for one account. Used by the "Load sample data" /
 * "Reset demo" buttons and `npm run db:seed -- <userId>`. The one deliberate exception to
 * "no hard deletes", and it only ever touches the given account.
 */
export async function seedDatabase(db: typeof Db, userId: string) {
  await clearUserData(db, userId);

  const vendorRows = await db
    .insert(s.vendors)
    .values(VENDORS.map(({ name, taxId, email }) => ({ userId, name, taxId, email })))
    .returning();

  const poRows = await db
    .insert(s.purchaseOrders)
    .values(PURCHASE_ORDERS.map((p) => ({ userId, poNumber: p.poNumber, vendorId: vendorRows[p.vendorIndex].id })))
    .returning();
  const poId = (n: string) => poRows.find((r) => r.poNumber === n)!.id;

  await db.insert(s.poLines).values(
    PURCHASE_ORDERS.flatMap((p) => p.lines.map((l) => ({ ...l, poId: poId(p.poNumber) }))),
  );

  const grnRows = await db
    .insert(s.goodsReceipts)
    .values(GOODS_RECEIPTS.map((g) => ({ userId, grnNumber: g.grnNumber, poId: poId(g.poNumber) })))
    .returning();
  await db.insert(s.grnLines).values(
    GOODS_RECEIPTS.flatMap((g) => {
      const grnId = grnRows.find((r) => r.grnNumber === g.grnNumber)!.id;
      return g.lines.map((l) => ({ ...l, grnId }));
    }),
  );

  // Historic, already-approved invoices (for duplicate detection).
  for (const h of HISTORIC_INVOICES) {
    const subtotal = h.lines.reduce((sum, l) => sum + l.qty * l.unitPriceCents, 0);
    const tax = Math.round(subtotal * MATCH_CONFIG.taxRate);
    const [inv] = await db
      .insert(s.invoices)
      .values({
        userId,
        label: `${VENDORS[h.vendorIndex].name} ${h.invoiceNumber} (paid)`,
        rawText: "(historic record)",
        vendorId: vendorRows[h.vendorIndex].id,
        invoiceNumber: h.invoiceNumber,
        poNumber: h.poNumber,
        invoiceDate: h.date,
        subtotalCents: subtotal,
        taxCents: tax,
        totalCents: subtotal + tax,
        status: "approved",
      })
      .returning();
    await db.insert(s.invoiceLines).values(h.lines.map((l) => ({ ...l, invoiceId: inv.id })));
  }

  // Sample invoices arrive as raw text only; the agent extracts the fields.
  await db.insert(s.invoices).values(
    SAMPLE_INVOICES.map((x) => ({ userId, label: x.label, rawText: x.rawText, isSample: true })),
  );

  await db.insert(s.auditLog).values({ userId, actor: "system", action: "demo_reset" });
}
