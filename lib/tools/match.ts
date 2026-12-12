// Pure three-way match. No DB, no LLM: easy to unit-test and to explain.
import { MATCH_CONFIG } from "../config";
import type { Discrepancy, ToolOutput } from "./schemas";

export type MatchInput = {
  lines: { sku: string; qty: number; unitPriceCents: number }[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  poLines: { sku: string; qty: number; unitPriceCents: number }[];
  hasReceipt: boolean;
  receivedBySku: Record<string, number>;
  /** Units of each item already billed to this PO on other approved or pending bills. */
  billedBeforeBySku?: Record<string, number>;
};

/** Sums quantities per item code, so "st-beam-6" and "ST-BEAM-6 " count as one item. */
function sumBySku(entries: Iterable<[string, number]>) {
  const out: Record<string, number> = {};
  for (const [sku, qty] of entries) out[skuKey(sku)] = (out[skuKey(sku)] ?? 0) + qty;
  return out;
}

const dollars = (c: number) => Math.round(c) / 100;
const close = (a: number, b: number) => Math.abs(a - b) <= MATCH_CONFIG.centsTolerance;
/** Item codes match regardless of case and surrounding spaces ("st-beam-6 " = "ST-BEAM-6"). */
export const skuKey = (sku: string) => sku.trim().toUpperCase();

export function threeWayMatch(m: MatchInput, cfg = MATCH_CONFIG): ToolOutput<"three_way_match"> {
  const discrepancies: Discrepancy[] = [];

  if (!m.hasReceipt) {
    discrepancies.push({
      type: "missing_goods_receipt",
      message: "No goods receipt exists for this PO: nothing has been recorded as delivered.",
    });
  }

  const receivedByKey = sumBySku(Object.entries(m.receivedBySku));
  // Quantities are checked per item, not per line: the same item split over two lines, or billed
  // again on a later bill for the same PO, must not add up to more than was ordered or received.
  const billedNowByKey = sumBySku(m.lines.map((l) => [l.sku, l.qty]));
  const billedBeforeByKey = sumBySku(Object.entries(m.billedBeforeBySku ?? {}));
  const qtyFlagged = new Set<string>(); // one quantity message per item, however many lines it has
  const lines = m.lines.map((l) => {
    const po = m.poLines.find((p) => skuKey(p.sku) === skuKey(l.sku));
    const received = m.hasReceipt ? (receivedByKey[skuKey(l.sku)] ?? 0) : null;
    const base = {
      sku: l.sku,
      invoiceQty: l.qty,
      poQty: po?.qty ?? null,
      receivedQty: received,
      invoicePrice: dollars(l.unitPriceCents),
      poPrice: po ? dollars(po.unitPriceCents) : null,
    };

    if (!po) {
      discrepancies.push({ type: "quantity_variance", sku: l.sku, message: `${l.sku} is billed but is not on the PO.` });
      return { ...base, priceVariancePct: null, status: "not_on_po" as const };
    }

    const pct = Math.round(((l.unitPriceCents - po.unitPriceCents) / po.unitPriceCents) * 10_000) / 100;
    let status: "ok" | "price_variance" | "quantity_variance" = "ok";

    if (Math.abs(pct) > cfg.priceTolerancePct) {
      status = "price_variance";
      discrepancies.push({
        type: "price_variance",
        sku: l.sku,
        message: `${l.sku}: billed $${base.invoicePrice.toFixed(2)} vs PO $${base.poPrice!.toFixed(2)} (${pct > 0 ? "+" : ""}${pct}%, tolerance ±${cfg.priceTolerancePct}%).`,
      });
    }
    const key = skuKey(l.sku);
    const before = billedBeforeByKey[key] ?? 0;
    const billed = billedNowByKey[key] + before;
    let qtyProblem: string | null = null;
    if (billed > po.qty + cfg.qtyTolerance) qtyProblem = `PO ordered ${po.qty}`;
    else if (received !== null && billed > received + cfg.qtyTolerance) qtyProblem = `only ${received} received`;
    if (qtyProblem) {
      status = "quantity_variance";
      if (!qtyFlagged.has(key)) {
        qtyFlagged.add(key);
        const billedText = before ? `${billedNowByKey[key]} on this bill plus ${before} on earlier bills (${billed} in all)` : `${billed}`;
        discrepancies.push({ type: "quantity_variance", sku: l.sku, message: `${l.sku}: billed ${billedText} but ${qtyProblem}.` });
      }
    }
    return { ...base, priceVariancePct: pct, status };
  });

  // Invoice arithmetic: lines → subtotal, tax rate, subtotal + tax → total.
  const lineSum = m.lines.reduce((s, l) => s + l.qty * l.unitPriceCents, 0);
  const expectedTax = Math.round(m.subtotalCents * cfg.taxRate);
  const subtotalOk = close(lineSum, m.subtotalCents);
  const totalOk = close(m.subtotalCents + m.taxCents, m.totalCents);
  const taxOk = close(expectedTax, m.taxCents);

  if (!subtotalOk) {
    discrepancies.push({ type: "total_mismatch", message: `Line amounts sum to $${dollars(lineSum).toFixed(2)} but subtotal says $${dollars(m.subtotalCents).toFixed(2)}.` });
  }
  if (!totalOk) {
    discrepancies.push({ type: "total_mismatch", message: `Subtotal + tax = $${dollars(m.subtotalCents + m.taxCents).toFixed(2)} but total says $${dollars(m.totalCents).toFixed(2)}.` });
  }
  if (!taxOk) {
    discrepancies.push({ type: "tax_mismatch", message: `Tax should be $${dollars(expectedTax).toFixed(2)} (${cfg.taxRate * 100}%) but invoice says $${dollars(m.taxCents).toFixed(2)}.` });
  }

  return {
    lines,
    totalsOk: subtotalOk && totalOk,
    taxOk,
    invoiceTotal: dollars(m.totalCents),
    discrepancies,
    tolerances: { pricePct: cfg.priceTolerancePct, qty: cfg.qtyTolerance },
  };
}

/** Normalises vendor names so "ACME Steel Ltd." matches "Acme Steel". */
export function normaliseVendorName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(ltd|limited|pvt|private|plc|inc|llc|co|corp|company|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const normaliseInvoiceNumber = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const toCents = (usd: number) => Math.round(usd * 100);
