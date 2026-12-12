"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/lib/db";
import { DEMO_LIMITS as L } from "@/lib/config";
import { HOUR, clientIp, takeToken } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth/user";
import { normaliseVendorName } from "@/lib/tools/match";
import { ORDER_LIMITS, isoDay, orderTotalCents, parseOrderForm, parseReceiptForm } from "@/lib/orders/validate";
import { deliveryPrefill, orderPrefill, type DeliveryPrefill, type OrderPrefill } from "@/lib/orders/prefill";
import { readDeliveryDocument, readOrderDocument } from "@/lib/orders/read-file";
import { UploadError } from "@/lib/upload/extract";
import { UPLOAD_LIMITS } from "@/lib/upload/file";
import { flushTraces } from "@/lib/telemetry";

const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && ((e as { code?: string }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505");

/** Saves a new purchase order (and, if asked, a new supplier) for the signed-in user. */
export async function createOrder(_: unknown, form: FormData): Promise<{ error: string } | void> {
  const user = await requireUser("/orders/new");
  const parsed = parseOrderForm(form);
  if ("error" in parsed) return parsed;
  const { order } = parsed;

  const limited = await takeToken("order", [
    { key: `u:${user.id}`, max: L.ordersPerHour, windowMs: HOUR, message: `You can create up to ${L.ordersPerHour} orders an hour.` },
  ]);
  if (limited) return { error: limited };

  const taken = await db.query.purchaseOrders.findFirst({
    where: and(eq(s.purchaseOrders.userId, user.id), eq(s.purchaseOrders.poNumber, order.poNumber)),
  });
  if (taken) return { error: `You already have an order numbered ${order.poNumber}. Use a different number.` };

  // Find or create the supplier, always inside this user's own list.
  let vendorId: number;
  let vendorName: string;
  if (order.supplier.kind === "existing") {
    const v = await db.query.vendors.findFirst({
      where: and(eq(s.vendors.id, order.supplier.vendorId), eq(s.vendors.userId, user.id), eq(s.vendors.active, true)),
    });
    if (!v) return { error: "That supplier was not found. Choose another one." };
    vendorId = v.id;
    vendorName = v.name;
  } else {
    const wanted = normaliseVendorName(order.supplier.name);
    const mine = await db.select({ id: s.vendors.id, name: s.vendors.name }).from(s.vendors).where(eq(s.vendors.userId, user.id));
    const same = mine.find((v) => normaliseVendorName(v.name) === wanted);
    if (same) return { error: `${same.name} is already in your suppliers. Pick it from the list instead.` };
    const [v] = await db
      .insert(s.vendors)
      .values({ userId: user.id, name: order.supplier.name, email: order.supplier.email, taxId: order.supplier.taxId })
      .returning({ id: s.vendors.id, name: s.vendors.name });
    vendorId = v.id;
    vendorName = v.name;
  }

  let poId: number;
  try {
    const [po] = await db
      .insert(s.purchaseOrders)
      .values({ userId: user.id, poNumber: order.poNumber, vendorId })
      .returning({ id: s.purchaseOrders.id });
    poId = po.id;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `You already have an order numbered ${order.poNumber}. Use a different number.` };
    throw e;
  }
  try {
    await db.insert(s.poLines).values(order.lines.map((l) => ({ ...l, poId })));
  } catch (e) {
    // The HTTP driver has no transactions: undo the empty order so it never shows without items.
    await db.delete(s.purchaseOrders).where(eq(s.purchaseOrders.id, poId));
    throw e;
  }

  await db.insert(s.auditLog).values({
    userId: user.id,
    actor: "human",
    action: "po_created",
    details: {
      poNumber: order.poNumber,
      vendor: vendorName,
      newVendor: order.supplier.kind === "new",
      items: order.lines.length,
      totalCents: orderTotalCents(order.lines),
    },
  });
  revalidatePath("/orders");
  redirect(`/orders?created=${encodeURIComponent(order.poNumber)}`);
}

/** Records what actually arrived for one order (a goods receipt). Bound to the order id on the page. */
export async function recordDelivery(poId: number, _: unknown, form: FormData): Promise<{ error: string } | void> {
  const user = await requireUser(`/orders/${poId}`);
  if (!Number.isInteger(poId) || poId < 1) return { error: "This order was not found." };
  const po = await db.query.purchaseOrders.findFirst({ where: and(eq(s.purchaseOrders.id, poId), eq(s.purchaseOrders.userId, user.id)) });
  if (!po) return { error: "This order was not found." };
  const lines = await db.select({ id: s.poLines.id, sku: s.poLines.sku }).from(s.poLines).where(eq(s.poLines.poId, po.id));

  const parsed = parseReceiptForm(form, lines);
  if ("error" in parsed) return parsed;
  const { receipt } = parsed;
  if (receipt.receivedAt.getTime() < po.createdAt.getTime() - 24 * 60 * 60 * 1000) {
    return { error: `The goods can't arrive before the order was placed (${isoDay(po.createdAt)}).` };
  }

  const limited = await takeToken("order", [
    { key: `u:${user.id}`, max: L.ordersPerHour, windowMs: HOUR, message: `You can save up to ${L.ordersPerHour} orders and deliveries an hour.` },
  ]);
  if (limited) return { error: limited };

  let grnId: number;
  try {
    const [grn] = await db
      .insert(s.goodsReceipts)
      .values({ userId: user.id, grnNumber: receipt.grnNumber, poId: po.id, receivedAt: receipt.receivedAt })
      .returning({ id: s.goodsReceipts.id });
    grnId = grn.id;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `You already have a delivery numbered ${receipt.grnNumber}. Use a different number.` };
    throw e;
  }
  try {
    await db.insert(s.grnLines).values(receipt.lines.map((l) => ({ grnId, sku: l.sku, qtyReceived: l.qty })));
  } catch (e) {
    await db.delete(s.goodsReceipts).where(eq(s.goodsReceipts.id, grnId)); // no transactions over HTTP: undo the empty receipt
    throw e;
  }

  await db.insert(s.auditLog).values({
    userId: user.id,
    actor: "human",
    action: "goods_received",
    details: { poNumber: po.poNumber, grnNumber: receipt.grnNumber, units: receipt.lines.reduce((n, l) => n + l.qty, 0), items: receipt.lines.length },
  });
  revalidatePath("/orders");
  redirect(`/orders/${po.id}?received=${encodeURIComponent(receipt.grnNumber)}`);
}

// ── Fill a form from a file ──────────────────────────────────────────────────
// These only read: they return values for the form, and the user still checks and saves.

async function fileFrom(form: FormData, userId: string): Promise<{ bytes: Uint8Array } | { error: string }> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF or a photo first." };
  if (file.size > UPLOAD_LIMITS.maxBytes) return { error: "The file is larger than 4 MB. Please choose a smaller file." };
  // Shares the upload allowance: reading a file costs the same as uploading a bill.
  const limited = await takeToken("upload", [
    { key: `u:${userId}`, max: L.uploadsPerHour, windowMs: HOUR, message: `You can read up to ${L.uploadsPerHour} files an hour.` },
    { key: `ip:${await clientIp()}`, max: L.uploadsPerHour, windowMs: HOUR, message: `You can read up to ${L.uploadsPerHour} files an hour.` },
    { key: "global", max: L.uploadsPerHourGlobal, windowMs: HOUR, message: "Lots of files were read in the last hour. Please try again later." },
  ]);
  if (limited) return { error: limited };
  return { bytes: new Uint8Array(await file.arrayBuffer()) };
}

const readFailed = (e: unknown, what: string) => {
  if (e instanceof UploadError) return { error: e.message };
  console.error(`${what} read failed`, e); // details stay in the server log
  return { error: "Something went wrong while reading this file. Please try again or fill the form by hand." };
};

export async function readOrderFile(form: FormData): Promise<{ error: string } | { prefill: OrderPrefill }> {
  const user = await requireUser("/orders/new");
  const got = await fileFrom(form, user.id);
  if ("error" in got) return got;
  after(flushTraces); // send the reading step's trace before the function is frozen
  try {
    const [doc, vendors] = await Promise.all([
      readOrderDocument(got.bytes),
      db.select({ id: s.vendors.id, name: s.vendors.name }).from(s.vendors).where(and(eq(s.vendors.userId, user.id), eq(s.vendors.active, true))),
    ]);
    return { prefill: orderPrefill(doc, vendors, ORDER_LIMITS.maxLines) };
  } catch (e) {
    return readFailed(e, "order file");
  }
}

export async function readDeliveryFile(poId: number, form: FormData, today: string): Promise<{ error: string } | { prefill: DeliveryPrefill }> {
  const user = await requireUser(`/orders/${poId}`);
  if (!Number.isInteger(poId) || poId < 1) return { error: "This order was not found." };
  const po = await db.query.purchaseOrders.findFirst({ where: and(eq(s.purchaseOrders.id, poId), eq(s.purchaseOrders.userId, user.id)) });
  if (!po) return { error: "This order was not found." };
  const got = await fileFrom(form, user.id);
  if ("error" in got) return got;
  after(flushTraces);
  try {
    const [doc, lines] = await Promise.all([
      readDeliveryDocument(got.bytes),
      db.select({ id: s.poLines.id, sku: s.poLines.sku, description: s.poLines.description }).from(s.poLines).where(eq(s.poLines.poId, po.id)),
    ]);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : isoDay(new Date());
    return { prefill: deliveryPrefill(doc, { poNumber: po.poNumber, lines }, day) };
  } catch (e) {
    return readFailed(e, "delivery file");
  }
}
