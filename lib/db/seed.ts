import { eq, inArray, sql } from "drizzle-orm";
import type { db as Db } from "./index";
import * as s from "./schema";
import {
  VENDORS, PURCHASE_ORDERS, GOODS_RECEIPTS, HISTORIC_INVOICES, SAMPLE_INVOICES, poByNumber,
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
    db.delete(s.payments).where(eq(s.payments.userId, userId)),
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

/**
 * The 3 demo bills every new account starts with: one that passes, one with a price problem and one
 * with a short delivery. Each comes with its supplier, order and delivery, so a real check works.
 */
export const STARTER = [
  { key: "brightline-clean", po: "PO-2004", label: "Brightline INV-B-310 (demo · should pass)" },
  { key: "delta-price", po: "PO-2010", label: "Delta INV-D-901 (demo · price too high)" },
  { key: "fulcrum-short-ship", po: "PO-2016", label: "Fulcrum INV-F-410 (demo · short delivery)" },
] as const;

/**
 * Adds the starter demos to an empty account. Safe to call twice at once: the per-account unique
 * supplier names act as a lock, so only the first call inserts anything. Returns whether it did.
 */
export async function seedStarter(db: typeof Db, userId: string): Promise<boolean> {
  const pos = STARTER.map((x) => poByNumber(x.po));
  const vendorIdx = [...new Set(pos.map((p) => p.vendorIndex))];
  const vendorRows = await db
    .insert(s.vendors)
    .values(vendorIdx.map((i) => ({ userId, name: VENDORS[i].name, taxId: VENDORS[i].taxId, email: VENDORS[i].email })))
    .onConflictDoNothing()
    .returning();
  if (vendorRows.length !== vendorIdx.length) {
    // Someone else got here first (or the account already has these suppliers): undo our part and stop.
    if (vendorRows.length) await db.delete(s.vendors).where(inArray(s.vendors.id, vendorRows.map((v) => v.id)));
    return false;
  }
  const vendorId = (i: number) => vendorRows.find((v) => v.name === VENDORS[i].name)!.id;

  const poRows = await db
    .insert(s.purchaseOrders)
    .values(pos.map((p) => ({ userId, poNumber: p.poNumber, vendorId: vendorId(p.vendorIndex) })))
    .returning();
  const poId = (n: string) => poRows.find((r) => r.poNumber === n)!.id;
  await db.insert(s.poLines).values(pos.flatMap((p) => p.lines.map((l) => ({ ...l, poId: poId(p.poNumber) }))));

  const grns = GOODS_RECEIPTS.filter((g) => pos.some((p) => p.poNumber === g.poNumber));
  const grnRows = await db
    .insert(s.goodsReceipts)
    .values(grns.map((g) => ({ userId, grnNumber: g.grnNumber, poId: poId(g.poNumber) })))
    .returning();
  await db.insert(s.grnLines).values(
    grns.flatMap((g) => g.lines.map((l) => ({ ...l, grnId: grnRows.find((r) => r.grnNumber === g.grnNumber)!.id }))),
  );

  await db.insert(s.invoices).values(
    STARTER.map((x) => ({ userId, label: x.label, rawText: SAMPLE_INVOICES.find((i) => i.key === x.key)!.rawText, isSample: true })),
  );
  await db.insert(s.auditLog).values({ userId, actor: "system", action: "starter_added", details: { bills: STARTER.length } });
  return true;
}

/** True for an account that has never had any data or activity: the only kind that gets the starter demos. */
export async function isBrandNew(db: typeof Db, userId: string) {
  const [row] = await db.execute<{ used: boolean }>(sql`
    select exists(select 1 from ${s.vendors} where ${s.vendors.userId} = ${userId})
        or exists(select 1 from ${s.invoices} where ${s.invoices.userId} = ${userId})
        or exists(select 1 from ${s.auditLog} where ${s.auditLog.userId} = ${userId}) as used`).then((r) => r.rows);
  return !row?.used;
}
