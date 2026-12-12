// Turns the "New order" form into a clean, checked order. Pure code: no database, easy to test.
import { normaliseVendorName } from "@/lib/tools/match";

export const ORDER_LIMITS = { maxLines: 50, maxQty: 1_000_000, maxPrice: 1_000_000, maxText: 120 } as const;

export type OrderLineInput = { sku: string; description: string; qty: number; unitPriceCents: number };
export type NewOrder = {
  poNumber: string;
  supplier: { kind: "existing"; vendorId: number } | { kind: "new"; name: string; email: string; taxId: string };
  lines: OrderLineInput[];
};

const text = (v: FormDataEntryValue | null | undefined) =>
  (typeof v === "string" ? v : "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PO_NUMBER = /^[A-Za-z0-9][A-Za-z0-9\-/._]{1,39}$/;

/** Reads and checks the form. Returns the order, or the first problem in plain words. */
export function parseOrderForm(form: FormData): { order: NewOrder } | { error: string } {
  const poNumber = text(form.get("poNumber")).toUpperCase();
  if (!PO_NUMBER.test(poNumber)) return { error: "Give the order a number, like PO-2026-001 (letters, digits and dashes)." };

  let supplier: NewOrder["supplier"];
  if (text(form.get("supplierMode")) === "new") {
    const name = text(form.get("supplierName"));
    const email = text(form.get("supplierEmail")).toLowerCase();
    const taxId = text(form.get("supplierTaxId"));
    if (name.length < 2 || !normaliseVendorName(name)) return { error: "Enter the supplier's company name." };
    if (name.length > ORDER_LIMITS.maxText) return { error: "The supplier name is too long." };
    if (email && (!EMAIL.test(email) || email.length > ORDER_LIMITS.maxText)) return { error: "The supplier email doesn't look right." };
    if (taxId.length > 40) return { error: "The tax ID is too long." };
    supplier = { kind: "new", name, email, taxId };
  } else {
    const vendorId = Number(text(form.get("vendorId")));
    if (!Number.isInteger(vendorId) || vendorId < 1) return { error: "Choose a supplier." };
    supplier = { kind: "existing", vendorId };
  }

  const skus = form.getAll("sku");
  const descs = form.getAll("description");
  const qtys = form.getAll("qty");
  const prices = form.getAll("price");
  if (skus.length > ORDER_LIMITS.maxLines) return { error: `An order can have up to ${ORDER_LIMITS.maxLines} items.` };

  const lines: OrderLineInput[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < skus.length; i++) {
    const sku = text(skus[i]).toUpperCase();
    const description = text(descs[i]);
    const qtyRaw = text(qtys[i]);
    const priceRaw = text(prices[i]).replace(/[$,\s]/g, "");
    if (!sku && !description && !qtyRaw && !priceRaw) continue; // an empty row is just ignored
    const row = `Item ${i + 1}`;
    if (!sku) return { error: `${row}: add the item code from the supplier's catalogue.` };
    if (sku.length > 40 || !/^[A-Z0-9][A-Z0-9\-_./]*$/.test(sku)) return { error: `${row}: the item code can only use letters, digits and - _ . /` };
    if (seen.has(sku)) return { error: `${row}: item code ${sku} is listed twice. Put it on one line.` };
    seen.add(sku);
    if (!description) return { error: `${row}: describe the item.` };
    if (description.length > ORDER_LIMITS.maxText) return { error: `${row}: the description is too long.` };
    const qty = Number(qtyRaw);
    if (!Number.isInteger(qty) || qty < 1 || qty > ORDER_LIMITS.maxQty) return { error: `${row}: the quantity must be a whole number of at least 1.` };
    const price = Number(priceRaw);
    if (!priceRaw || !Number.isFinite(price) || price <= 0 || price > ORDER_LIMITS.maxPrice) return { error: `${row}: enter the agreed price for one unit.` };
    if (!/^\d+(\.\d{1,2})?$/.test(priceRaw)) return { error: `${row}: the price can have at most 2 decimals.` };
    lines.push({ sku, description, qty, unitPriceCents: Math.round(price * 100) });
  }
  if (lines.length === 0) return { error: "Add at least one item to the order." };

  return { order: { poNumber, supplier, lines } };
}

/** Next free number like PO-2026-004, based on the numbers this account already uses. */
export function suggestPoNumber(existing: string[], year = new Date().getFullYear()) {
  const prefix = `PO-${year}-`;
  let max = 0;
  for (const n of existing) {
    if (n.startsWith(prefix)) {
      const k = Number(n.slice(prefix.length));
      if (Number.isInteger(k) && k > max) max = k;
    }
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

export const orderTotalCents = (lines: Pick<OrderLineInput, "qty" | "unitPriceCents">[]) =>
  lines.reduce((sum, l) => sum + l.qty * l.unitPriceCents, 0);

// ── Deliveries (goods receipts) ─────────────────────────────────────────────

export type ReceiptLineRef = { id: number; sku: string };
export type NewReceipt = { grnNumber: string; receivedAt: Date; lines: { sku: string; qty: number }[] };

const DAY = 24 * 60 * 60 * 1000;
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Reads the "Record delivery" form for one order. Only that order's lines are accepted. */
export function parseReceiptForm(form: FormData, poLines: ReceiptLineRef[], now = new Date()): { receipt: NewReceipt } | { error: string } {
  const grnNumber = text(form.get("grnNumber")).toUpperCase();
  if (!PO_NUMBER.test(grnNumber)) return { error: "Give the delivery a note number, like GRN-2026-001." };

  const day = text(form.get("receivedAt"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choose the date the goods arrived." };
  const receivedAt = new Date(`${day}T12:00:00Z`); // midday UTC: the same calendar day in every time zone
  if (Number.isNaN(receivedAt.getTime()) || isoDay(receivedAt) !== day) return { error: "Choose the date the goods arrived." };
  if (receivedAt.getTime() > now.getTime() + DAY) return { error: "The delivery date can't be in the future." };
  if (receivedAt.getTime() < now.getTime() - 366 * DAY) return { error: "The delivery date is more than a year ago." };

  const byId = new Map(poLines.map((l) => [String(l.id), l]));
  const ids = form.getAll("lineId");
  const qtys = form.getAll("got");
  if (ids.length > ORDER_LIMITS.maxLines) return { error: "Too many items." };
  const lines: NewReceipt["lines"] = [];
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    const line = byId.get(text(ids[i]));
    if (!line || seen.has(line.sku)) return { error: "This form is out of date. Reload the page and try again." };
    seen.add(line.sku);
    const raw = text(qtys[i]);
    if (raw === "" || raw === "0") continue; // nothing of this item came this time
    const qty = Number(raw);
    if (!Number.isInteger(qty) || qty < 0 || qty > ORDER_LIMITS.maxQty) return { error: `${line.sku}: enter a whole number of units.` };
    lines.push({ sku: line.sku, qty });
  }
  if (lines.length === 0) return { error: "Enter how many units arrived for at least one item." };
  return { receipt: { grnNumber, receivedAt, lines } };
}

/** GRN-2026-003 for order PO-2026-003; GRN-2026-003-2 for its second delivery, and so on. */
export function suggestGrnNumber(poNumber: string, taken: string[]) {
  const base = /^PO/i.test(poNumber) ? poNumber.replace(/^PO/i, "GRN") : `GRN-${poNumber}`;
  const used = new Set(taken.map((t) => t.toUpperCase()));
  if (!used.has(base.toUpperCase())) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`.toUpperCase())) return `${base}-${n}`;
}
