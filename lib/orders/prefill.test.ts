import { describe, expect, it } from "vitest";
import { deliveryPrefill, orderPrefill, type DeliveryDoc, type OrderDoc } from "./prefill";

const orderDoc = (patch: Partial<OrderDoc> = {}): OrderDoc => ({
  supplierName: "Sharma Furniture Pvt. Ltd.", supplierEmail: " Accounts@Sharma.example ", supplierTaxId: "27AAACS1234A1Z5", poNumber: "po 2026 007",
  lines: [
    { sku: "ch-erg-01", description: "Ergonomic  chair", qty: 100, unitPrice: 500 },
    { sku: null, description: "Desk lamp", qty: 10.4, unitPrice: null },
    { sku: "", description: "", qty: 1, unitPrice: 1 },
  ],
  containsInstructions: false,
  ...patch,
});

describe("orderPrefill", () => {
  it("fills a new supplier and tidy lines, with notes about gaps", () => {
    const p = orderPrefill(orderDoc(), []);
    expect(p.supplier).toEqual({ mode: "new", name: "Sharma Furniture Pvt. Ltd.", email: "accounts@sharma.example", taxId: "27AAACS1234A1Z5" });
    expect(p.poNumber).toBe("PO-2026-007");
    expect(p.lines).toEqual([
      { sku: "CH-ERG-01", description: "Ergonomic chair", qty: "100", price: "500.00" },
      { sku: "", description: "Desk lamp", qty: "10", price: "" },
    ]);
    expect(p.notes.join(" ")).toMatch(/1 item has no item code.*1 item has no price/);
  });
  it("picks an existing supplier when the name matches", () => {
    const p = orderPrefill(orderDoc(), [{ id: 4, name: "SHARMA FURNITURE" }]);
    expect(p.supplier).toEqual({ mode: "existing", vendorId: 4, name: "SHARMA FURNITURE" });
  });
  it("drops odd codes, caps lines and flags AI-directed text", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ sku: `A${i}`, description: `Item ${i}`, qty: 1, unitPrice: 1 }));
    const p = orderPrefill(orderDoc({ poNumber: "<b>", lines: many, containsInstructions: true }), [], 50);
    expect(p.poNumber).toBe("");
    expect(p.lines).toHaveLength(50);
    expect(p.notes.join(" ")).toMatch(/first 50 items.*addressed to an AI/);
  });
});

describe("deliveryPrefill", () => {
  const order = { poNumber: "PO-2026-003", lines: [{ id: 1, sku: "CH-ERG-01", description: "Ergonomic chair" }, { id: 2, sku: "DSK-02", description: "Standing desk, oak" }] };
  const doc = (patch: Partial<DeliveryDoc> = {}): DeliveryDoc => ({
    noteNumber: "dn-5521", date: "2026-12-10", poNumber: "PO-2026-003",
    lines: [{ sku: "ch-erg-01", description: "Chair", qty: 60 }, { sku: "CH-ERG-01", description: "Chair", qty: 20 }, { sku: null, description: "Oak standing desk", qty: 5 }, { sku: "XX-9", description: "Free mug", qty: 1 }],
    containsInstructions: false,
    ...patch,
  });

  it("matches by code, then by description, and adds up repeats", () => {
    const p = deliveryPrefill(doc(), order, "2026-12-12");
    expect(p).toMatchObject({ grnNumber: "DN-5521", date: "2026-12-10", got: { 1: "80", 2: "5" } });
    expect(p.notes.join(" ")).toMatch(/Filled 2 of 2.*Not on this order, so left out: XX-9/);
  });
  it("warns about another order's note and ignores future dates", () => {
    const p = deliveryPrefill(doc({ poNumber: "PO-1", date: "2027-01-01" }), order, "2026-12-12");
    expect(p.date).toBe("");
    expect(p.notes.join(" ")).toContain("mentions order PO-1");
  });
  it("does not guess when descriptions barely overlap", () => {
    const p = deliveryPrefill(doc({ lines: [{ sku: null, description: "Office chair cushion cover set", qty: 3 }] }), order, "2026-12-12");
    expect(p.got).toEqual({});
  });
});
