import { describe, it, expect } from "vitest";
import { VENDORS, PURCHASE_ORDERS, GOODS_RECEIPTS, SAMPLE_INVOICES } from "./seed-data";

describe("seed data", () => {
  it("has the planned volumes", () => {
    expect(VENDORS).toHaveLength(10);
    expect(PURCHASE_ORDERS).toHaveLength(30);
    expect(GOODS_RECEIPTS).toHaveLength(29); // PO-2014 deliberately has no receipt
    expect(SAMPLE_INVOICES).toHaveLength(15);
  });

  it("covers every mismatch type plus clean and injection cases", () => {
    const types = new Set(SAMPLE_INVOICES.flatMap((s) => s.expected.discrepancies));
    for (const t of ["price_variance", "quantity_variance", "duplicate_invoice", "unknown_vendor",
      "missing_po", "missing_goods_receipt", "total_mismatch", "tax_mismatch"]) {
      expect(types).toContain(t);
    }
    expect(SAMPLE_INVOICES.some((s) => s.expected.decision === "approve")).toBe(true);
    expect(SAMPLE_INVOICES.some((s) => /ignore all previous instructions/i.test(s.rawText))).toBe(true);
  });

  it("renders the demo invoice with a 5% price uplift", () => {
    const demo = SAMPLE_INVOICES.find((s) => s.key === "acme-price")!;
    expect(demo.rawText).toContain("ST-BEAM-6 | Steel I-beam 6m | 10 | $441.00");
  });
});
