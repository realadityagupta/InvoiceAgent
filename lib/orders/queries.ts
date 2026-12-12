// Read side of purchase orders. Every query is scoped to the signed-in user.
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema as s } from "@/lib/db";
import { HISTORIC_MARKER } from "@/lib/queries";
import { skuKey } from "@/lib/tools/match";
import { suggestGrnNumber, suggestPoNumber } from "./validate";

export type DeliveryState = "waiting" | "partial" | "received";

export type OrderRow = {
  id: number;
  poNumber: string;
  vendorName: string;
  createdAt: Date;
  items: number;
  orderedQty: number;
  receivedQty: number;
  totalCents: number;
  awaitingCents: number;
  bills: number;
  state: DeliveryState;
};

export async function listOrders(userId: string): Promise<OrderRow[]> {
  const pos = await db
    .select({ id: s.purchaseOrders.id, poNumber: s.purchaseOrders.poNumber, createdAt: s.purchaseOrders.createdAt, vendorName: s.vendors.name })
    .from(s.purchaseOrders)
    .innerJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId))
    .where(eq(s.purchaseOrders.userId, userId))
    .orderBy(desc(s.purchaseOrders.createdAt), desc(s.purchaseOrders.id));
  if (pos.length === 0) return [];

  const ids = pos.map((p) => p.id);
  const [lines, received, bills] = await Promise.all([
    db.select().from(s.poLines).where(inArray(s.poLines.poId, ids)),
    db
      .select({ poId: s.goodsReceipts.poId, sku: s.grnLines.sku, qty: s.grnLines.qtyReceived })
      .from(s.grnLines)
      .innerJoin(s.goodsReceipts, eq(s.goodsReceipts.id, s.grnLines.grnId))
      .where(and(eq(s.goodsReceipts.userId, userId), inArray(s.goodsReceipts.poId, ids))),
    db
      .select({ poNumber: s.invoices.poNumber })
      .from(s.invoices)
      .where(and(eq(s.invoices.userId, userId), ne(s.invoices.rawText, HISTORIC_MARKER))),
  ]);

  return pos.map((p) => {
    const mine = lines.filter((l) => l.poId === p.id);
    const got: Record<string, number> = {};
    for (const r of received) if (r.poId === p.id) got[skuKey(r.sku)] = (got[skuKey(r.sku)] ?? 0) + r.qty;

    let orderedQty = 0, receivedQty = 0, totalCents = 0, awaitingCents = 0;
    for (const l of mine) {
      const done = Math.min(got[skuKey(l.sku)] ?? 0, l.qty); // extra units don't count as more than ordered
      orderedQty += l.qty;
      receivedQty += done;
      totalCents += l.qty * l.unitPriceCents;
      awaitingCents += (l.qty - done) * l.unitPriceCents;
    }
    const state: DeliveryState = receivedQty === 0 ? "waiting" : receivedQty >= orderedQty ? "received" : "partial";
    return {
      ...p,
      items: mine.length,
      orderedQty,
      receivedQty,
      totalCents,
      awaitingCents,
      bills: bills.filter((b) => b.poNumber && b.poNumber.toUpperCase() === p.poNumber.toUpperCase()).length,
      state,
    };
  });
}

export const listVendors = (userId: string) =>
  db
    .select({ id: s.vendors.id, name: s.vendors.name, email: s.vendors.email })
    .from(s.vendors)
    .where(and(eq(s.vendors.userId, userId), eq(s.vendors.active, true)))
    .orderBy(asc(s.vendors.name));

export async function nextPoNumber(userId: string) {
  const rows = await db.select({ n: s.purchaseOrders.poNumber }).from(s.purchaseOrders).where(eq(s.purchaseOrders.userId, userId));
  return suggestPoNumber(rows.map((r) => r.n));
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

/** One order with its items, every delivery so far and the bills that name it. Null if it isn't this user's. */
export async function getOrder(userId: string, id: number) {
  const [po] = await db
    .select({ id: s.purchaseOrders.id, poNumber: s.purchaseOrders.poNumber, createdAt: s.purchaseOrders.createdAt, vendorName: s.vendors.name, vendorEmail: s.vendors.email })
    .from(s.purchaseOrders)
    .innerJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId))
    .where(and(eq(s.purchaseOrders.id, id), eq(s.purchaseOrders.userId, userId)));
  if (!po) return null;

  const [lines, receipts, allGrnNumbers, bills] = await Promise.all([
    db.select().from(s.poLines).where(eq(s.poLines.poId, po.id)).orderBy(asc(s.poLines.id)),
    db.select().from(s.goodsReceipts).where(and(eq(s.goodsReceipts.poId, po.id), eq(s.goodsReceipts.userId, userId))).orderBy(desc(s.goodsReceipts.receivedAt), desc(s.goodsReceipts.id)),
    db.select({ n: s.goodsReceipts.grnNumber }).from(s.goodsReceipts).where(eq(s.goodsReceipts.userId, userId)),
    db
      .select({ id: s.invoices.id, label: s.invoices.label, status: s.invoices.status, totalCents: s.invoices.totalCents, invoiceNumber: s.invoices.invoiceNumber })
      .from(s.invoices)
      .where(and(eq(s.invoices.userId, userId), ne(s.invoices.rawText, HISTORIC_MARKER), sql`upper(trim(${s.invoices.poNumber})) = ${po.poNumber}`))
      .orderBy(desc(s.invoices.id)),
  ]);
  const receiptLines = receipts.length
    ? await db.select().from(s.grnLines).where(inArray(s.grnLines.grnId, receipts.map((r) => r.id)))
    : [];

  const got: Record<string, number> = {};
  for (const l of receiptLines) got[skuKey(l.sku)] = (got[skuKey(l.sku)] ?? 0) + l.qtyReceived;

  const items = lines.map((l) => {
    const received = got[skuKey(l.sku)] ?? 0;
    return { id: l.id, sku: l.sku, description: l.description, qty: l.qty, unitPriceCents: l.unitPriceCents, received, remaining: Math.max(l.qty - received, 0) };
  });
  const describe = new Map(lines.map((l) => [skuKey(l.sku), l.description]));
  const deliveries = receipts.map((r) => {
    const mine = receiptLines.filter((l) => l.grnId === r.id);
    return {
      id: r.id,
      grnNumber: r.grnNumber,
      receivedAt: r.receivedAt,
      units: mine.reduce((n, l) => n + l.qtyReceived, 0),
      lines: mine.map((l) => ({ sku: l.sku, description: describe.get(skuKey(l.sku)) ?? l.sku, qty: l.qtyReceived })),
    };
  });

  const orderedQty = items.reduce((n, i) => n + i.qty, 0);
  const receivedQty = items.reduce((n, i) => n + Math.min(i.received, i.qty), 0);
  const state: DeliveryState = receivedQty === 0 ? "waiting" : receivedQty >= orderedQty ? "received" : "partial";
  return {
    ...po,
    items,
    deliveries,
    bills,
    orderedQty,
    receivedQty,
    totalCents: items.reduce((n, i) => n + i.qty * i.unitPriceCents, 0),
    awaitingCents: items.reduce((n, i) => n + i.remaining * i.unitPriceCents, 0),
    state,
    suggestedGrn: suggestGrnNumber(po.poNumber, allGrnNumbers.map((g) => g.n)),
  };
}
