import { describe, expect, it } from "vitest";
import { orderTotalCents, parseOrderForm, parseReceiptForm, suggestGrnNumber, suggestPoNumber } from "./validate";

const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const good = { poNumber: "po-2026-001", supplierMode: "existing", vendorId: "3", sku: ["ch-1", ""], description: ["Chair", ""], qty: ["100", ""], price: ["500", ""] };

describe("parseOrderForm", () => {
  it("accepts a good order, tidies codes and skips empty rows", () => {
    const r = parseOrderForm(form(good));
    expect(r).toEqual({ order: { poNumber: "PO-2026-001", supplier: { kind: "existing", vendorId: 3 }, lines: [{ sku: "CH-1", description: "Chair", qty: 100, unitPriceCents: 50_000 }] } });
  });
  it("accepts a new supplier with optional fields left empty", () => {
    const r = parseOrderForm(form({ ...good, supplierMode: "new", supplierName: " Sharma  Furniture ", supplierEmail: "", supplierTaxId: "" }));
    expect("order" in r && r.order.supplier).toEqual({ kind: "new", name: "Sharma Furniture", email: "", taxId: "" });
  });
  it.each([
    [{ poNumber: "" }, "order a number"],
    [{ poNumber: "<script>" }, "order a number"],
    [{ vendorId: "abc" }, "Choose a supplier"],
    [{ supplierMode: "new", supplierName: "" }, "company name"],
    [{ supplierMode: "new", supplierName: "Acme", supplierEmail: "nope" }, "email"],
    [{ sku: [""], description: [""], qty: [""], price: [""] }, "at least one item"],
    [{ sku: ["", "x"], description: ["a", "b"], qty: ["1", "1"], price: ["1", "1"] }, "Item 1: add the item code"],
    [{ sku: ["A", "a"], description: ["x", "y"], qty: ["1", "1"], price: ["1", "1"] }, "listed twice"],
    [{ qty: ["0"] }, "whole number"],
    [{ qty: ["1.5"] }, "whole number"],
    [{ price: ["0"] }, "agreed price"],
    [{ price: ["-5"] }, "agreed price"],
    [{ price: ["1.234"] }, "2 decimals"],
  ])("rejects %j", (patch, msg) => {
    const r = parseOrderForm(form({ ...good, ...patch }));
    expect("error" in r && r.error).toContain(msg);
  });
  it("converts prices to whole cents without float drift", () => {
    const r = parseOrderForm(form({ ...good, price: ["$1,234.56"] }));
    expect("order" in r && r.order.lines[0].unitPriceCents).toBe(123_456);
  });
});

describe("suggestPoNumber", () => {
  it("continues after the highest number this year", () => {
    expect(suggestPoNumber(["PO-2001", "PO-2026-002", "PO-2026-010"], 2026)).toBe("PO-2026-011");
    expect(suggestPoNumber([], 2026)).toBe("PO-2026-001");
  });
});

it("orderTotalCents sums qty x price", () => {
  expect(orderTotalCents([{ qty: 2, unitPriceCents: 150 }, { qty: 1, unitPriceCents: 99 }])).toBe(399);
});

describe("parseReceiptForm", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  const lines = [{ id: 7, sku: "CH-1" }, { id: 8, sku: "DSK-2" }];
  const ok = { grnNumber: "grn-2026-001", receivedAt: "2026-12-11", lineId: ["7", "8"], got: ["80", ""] };
  const parse = (patch = {}) => parseReceiptForm(form({ ...ok, ...patch }), lines, now);

  it("keeps only items that arrived, at midday UTC on the chosen day", () => {
    expect(parse()).toEqual({ receipt: { grnNumber: "GRN-2026-001", receivedAt: new Date("2026-12-11T12:00:00Z"), lines: [{ sku: "CH-1", qty: 80 }] } });
  });
  it("allows more than ordered (the match flags it later)", () => {
    expect("receipt" in parse({ got: ["5000", "0"] })).toBe(true);
  });
  it.each([
    [{ grnNumber: "" }, "note number"],
    [{ receivedAt: "2026-02-30" }, "date the goods arrived"],
    [{ receivedAt: "yesterday" }, "date the goods arrived"],
    [{ receivedAt: "2026-12-14" }, "future"],
    [{ receivedAt: "2025-01-01" }, "more than a year"],
    [{ got: ["", "0"] }, "at least one item"],
    [{ got: ["1.5", ""] }, "whole number"],
    [{ lineId: ["7", "99"] }, "out of date"],
    [{ lineId: ["7", "7"] }, "out of date"],
  ])("rejects %j", (patch, msg) => {
    const r = parse(patch);
    expect("error" in r && r.error).toContain(msg);
  });
});

describe("suggestGrnNumber", () => {
  it("mirrors the order number and counts up for later deliveries", () => {
    expect(suggestGrnNumber("PO-2026-003", [])).toBe("GRN-2026-003");
    expect(suggestGrnNumber("PO-2026-003", ["grn-2026-003", "GRN-2026-003-2"])).toBe("GRN-2026-003-3");
    expect(suggestGrnNumber("ACME-9", [])).toBe("GRN-ACME-9");
  });
});
