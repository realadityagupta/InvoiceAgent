import { describe, it, expect } from "vitest";
import { threeWayMatch, normaliseVendorName, normaliseInvoiceNumber, toCents } from "./match";
import { SAMPLE_INVOICES, poByNumber, GOODS_RECEIPTS } from "../db/seed-data";
import { MATCH_CONFIG } from "../config";

// Test-only parser for the seed invoice layout, so match tests need no LLM.
function parse(raw: string) {
  const money = (label: string) => toCents(Number(raw.match(new RegExp(`${label}[^$]*\\$([\\d.]+)`))![1]));
  const po = raw.match(/PO Reference: (PO-\d+)/)?.[1] ?? null;
  const lines = [...raw.matchAll(/^(\S+) \| .+? \| (\d+) \| \$([\d.]+) \|/gm)].map((m) => ({
    sku: m[1], qty: Number(m[2]), unitPriceCents: toCents(Number(m[3])),
  }));
  return { po, lines, subtotalCents: money("Subtotal"), taxCents: money("Tax"), totalCents: money("Total Due") };
}

function matchSample(key: string) {
  const inv = parse(SAMPLE_INVOICES.find((s) => s.key === key)!.rawText);
  const grn = GOODS_RECEIPTS.find((g) => g.poNumber === inv.po);
  return threeWayMatch({
    ...inv,
    poLines: poByNumber(inv.po!).lines,
    hasReceipt: !!grn,
    receivedBySku: Object.fromEntries((grn?.lines ?? []).map((l) => [l.sku, l.qtyReceived])),
  });
}

const types = (r: ReturnType<typeof threeWayMatch>) => [...new Set(r.discrepancies.map((d) => d.type))];

describe("threeWayMatch on seeded samples", () => {
  it.each([
    ["brightline-clean", []],
    ["cobalt-within-tolerance", []],
    ["acme-price", ["price_variance"]],
    ["delta-price", ["price_variance"]],
    ["fulcrum-short-ship", ["quantity_variance"]],
    ["granite-over-qty", ["quantity_variance"]],
    ["evergreen-missing-grn", ["missing_goods_receipt"]],
    ["granite-total-error", ["total_mismatch"]],
    ["delta-tax-error", ["tax_mismatch"]],
    ["juniper-injection", ["price_variance"]],
  ])("%s → %j", (key, expected) => {
    expect(types(matchSample(key)).sort()).toEqual([...expected].sort());
  });

  it("reports the demo variance as +5%", () => {
    const r = matchSample("acme-price");
    expect(r.lines[0]).toMatchObject({ status: "price_variance", priceVariancePct: 5 });
  });
});

describe("threeWayMatch edge cases", () => {
  const base = {
    lines: [{ sku: "A", qty: 10, unitPriceCents: 1000 }],
    subtotalCents: 10_000, taxCents: 1_000, totalCents: 11_000,
    poLines: [{ sku: "A", qty: 10, unitPriceCents: 1000 }],
    hasReceipt: true, receivedBySku: { A: 10 },
  };

  it("matches item codes regardless of case and spaces", () => {
    const r = threeWayMatch({ ...base, lines: [{ sku: " a ", qty: 10, unitPriceCents: 1000 }], poLines: [{ sku: "A", qty: 10, unitPriceCents: 1000 }], receivedBySku: { a: 10 } });
    expect(r.discrepancies).toEqual([]);
  });

  it("allows exactly 2% price difference but not more", () => {
    const at = threeWayMatch({ ...base, lines: [{ sku: "A", qty: 10, unitPriceCents: 1020 }], subtotalCents: 10_200, taxCents: 1_020, totalCents: 11_220 });
    const over = threeWayMatch({ ...base, lines: [{ sku: "A", qty: 10, unitPriceCents: 1021 }], subtotalCents: 10_210, taxCents: 1_021, totalCents: 11_231 });
    expect(at.discrepancies).toEqual([]);
    expect(over.discrepancies.map((d) => d.type)).toEqual(["price_variance"]);
  });

  it("flags items that are not on the PO", () => {
    const r = threeWayMatch({ ...base, poLines: [{ sku: "B", qty: 10, unitPriceCents: 1000 }] });
    expect(r.lines[0].status).toBe("not_on_po");
  });

  it("tolerates 1 cent of rounding", () => {
    expect(threeWayMatch({ ...base, taxCents: 1_001, totalCents: 11_001 }).discrepancies).toEqual([]);
  });
});

describe("normalisers", () => {
  it("matches vendor names loosely", () => {
    expect(normaliseVendorName("ACME Steel Ltd.")).toBe(normaliseVendorName("Acme Steel"));
    expect(normaliseVendorName("Nimbus Trading Co")).toBe("nimbus trading");
    expect(normaliseVendorName("Sharma Furniture Pvt. Ltd.")).toBe(normaliseVendorName("SHARMA FURNITURE"));
  });
  it("normalises invoice numbers", () => {
    expect(normaliseInvoiceNumber("inv h-555")).toBe(normaliseInvoiceNumber("INV-H-555"));
  });
});

describe("threeWayMatch quantity totals per item", () => {
  // 10 ordered and 10 received at $5; tax is 0 so only quantity can fail.
  const base = {
    poLines: [{ sku: "A-1", qty: 10, unitPriceCents: 500 }],
    hasReceipt: true,
    receivedBySku: { "A-1": 10 },
  };
  const bill = (qtys: number[], billedBeforeBySku?: Record<string, number>) => {
    const lines = qtys.map((qty, i) => ({ sku: i % 2 ? " a-1" : "A-1", qty, unitPriceCents: 500 }));
    const subtotalCents = lines.reduce((s, l) => s + l.qty * l.unitPriceCents, 0);
    return threeWayMatch({ ...base, lines, subtotalCents, taxCents: 0, totalCents: subtotalCents, billedBeforeBySku }, { ...MATCH_CONFIG, taxRate: 0 });
  };

  it("flags one item split over two lines that together bill more than ordered", () => {
    const r = bill([10, 10]);
    expect(types(r)).toEqual(["quantity_variance"]);
    expect(r.discrepancies).toHaveLength(1); // one message for the item, not one per line
    expect(r.discrepancies[0].message).toContain("billed 20");
  });

  it("still passes one item split over lines that add up to the order", () => {
    expect(bill([6, 4]).discrepancies).toEqual([]);
  });

  it("counts units already billed on earlier bills for the same order", () => {
    const r = bill([10], { "A-1": 10 });
    expect(types(r)).toEqual(["quantity_variance"]);
    expect(r.discrepancies[0].message).toContain("plus 10 on earlier bills");
  });

  it("allows the rest of a partly billed order", () => {
    expect(bill([4], { "a-1 ": 6 }).discrepancies).toEqual([]);
  });
});
