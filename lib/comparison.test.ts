import { describe, expect, it } from "vitest";
import { threeWayMatch } from "./tools/match";
import { lineResult, overpay, undelivered } from "./comparison";

// One item, 10 ordered at $10.00, all received. Each test changes one thing.
const base = {
  lines: [{ sku: "A", qty: 10, unitPriceCents: 1000 }],
  subtotalCents: 10_000, taxCents: 1_000, totalCents: 11_000,
  poLines: [{ sku: "A", qty: 10, unitPriceCents: 1000 }],
  hasReceipt: true, receivedBySku: { A: 10 } as Record<string, number>,
};
const line = (over: Partial<typeof base> = {}) => threeWayMatch({ ...base, ...over }).lines[0];

describe("comparison table maths", () => {
  it("a clean line matches and costs nothing extra", () => {
    const l = line();
    expect(lineResult(l)).toBe("Matches");
    expect(overpay(l)).toBe(0);
    expect(undelivered(l)).toBe(false);
  });

  it("a missing delivery record is 'Not delivered' and the whole line is extra (#1)", () => {
    const l = line({ hasReceipt: false, receivedBySku: {} });
    expect(l.status).toBe("ok"); // the match itself has nothing to compare per line…
    expect(undelivered(l)).toBe(true);
    expect(lineResult(l)).toBe("Not delivered"); // …so the table must not say "Matches"
    expect(overpay(l)).toBe(100);
  });

  it("an overcharge costs the price difference times the quantity (Acme demo: 10 × $441 vs $420)", () => {
    const l = line({
      lines: [{ sku: "A", qty: 10, unitPriceCents: 44_100 }],
      poLines: [{ sku: "A", qty: 10, unitPriceCents: 42_000 }],
      subtotalCents: 441_000, taxCents: 44_100, totalCents: 485_100,
    });
    expect(lineResult(l)).toBe("5% over price");
    expect(overpay(l)).toBeCloseTo(210, 2);
  });

  it("a cheaper price is flagged but costs nothing extra", () => {
    const l = line({ lines: [{ sku: "A", qty: 10, unitPriceCents: 900 }], subtotalCents: 9_000, taxCents: 900, totalCents: 9_900 });
    expect(lineResult(l)).toBe("10% under price");
    expect(overpay(l)).toBe(0);
  });

  it("billing more than ordered charges the extra items", () => {
    const l = line({ lines: [{ sku: "A", qty: 12, unitPriceCents: 1000 }], receivedBySku: { A: 12 }, subtotalCents: 12_000, taxCents: 1_200, totalCents: 13_200 });
    expect(lineResult(l)).toBe("2 more than ordered");
    expect(overpay(l)).toBe(20);
  });

  it("billing more than arrived charges the missing items", () => {
    const l = line({ receivedBySku: { A: 7 } });
    expect(lineResult(l)).toBe("3 more than arrived");
    expect(overpay(l)).toBe(30);
  });

  it("an item not on the order is entirely extra", () => {
    const l = line({ lines: [{ sku: "Z", qty: 2, unitPriceCents: 500 }], subtotalCents: 1_000, taxCents: 100, totalCents: 1_100 });
    expect(lineResult(l)).toBe("Not on our order");
    expect(overpay(l)).toBe(10);
  });
});
