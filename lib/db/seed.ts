import { sql } from "drizzle-orm";
import type { db as Db } from "./index";
import * as s from "./schema";
import {
  VENDORS, PURCHASE_ORDERS, GOODS_RECEIPTS, HISTORIC_INVOICES, SAMPLE_INVOICES,
} from "./seed-data";
import { MATCH_CONFIG } from "../config";

/**
 * Wipes and re-creates all demo data. Used by `npm run db:seed` and the Reset button.
 * This is the one deliberate exception to "no hard deletes": it resets a shared demo.
 */
export async function seedDatabase(db: typeof Db) {
  await db.execute(sql`TRUNCATE audit_log, approvals, clarifications, agent_steps, agent_runs,
    invoice_lines, invoices, grn_lines, goods_receipts, po_lines, purchase_orders, vendors
    RESTART IDENTITY CASCADE`);

  const vendorRows = await db
    .insert(s.vendors)
    .values(VENDORS.map(({ name, taxId, email }) => ({ name, taxId, email })))
    .returning();

  const poRows = await db
    .insert(s.purchaseOrders)
    .values(PURCHASE_ORDERS.map((p) => ({ poNumber: p.poNumber, vendorId: vendorRows[p.vendorIndex].id })))
    .returning();
  const poId = (n: string) => poRows.find((r) => r.poNumber === n)!.id;

  await db.insert(s.poLines).values(
    PURCHASE_ORDERS.flatMap((p) => p.lines.map((l) => ({ ...l, poId: poId(p.poNumber) }))),
  );

  const grnRows = await db
    .insert(s.goodsReceipts)
    .values(GOODS_RECEIPTS.map((g) => ({ grnNumber: g.grnNumber, poId: poId(g.poNumber) })))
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
    SAMPLE_INVOICES.map((x) => ({ label: x.label, rawText: x.rawText, isSample: true })),
  );

  await db.insert(s.auditLog).values({ actor: "system", action: "demo_reset" });
}
