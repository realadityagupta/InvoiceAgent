import { describe, expect, it } from "vitest";
import { describeProblem, PROBLEM } from "./ui-text";

const names = { "ST-BEAM-6": "Steel I-beam 6m" };
const line = (over: object) => ({ sku: "ST-BEAM-6", invoiceQty: 10, poQty: 10, receivedQty: 10, priceVariancePct: null, ...over });

describe("describeProblem", () => {
  it("uses the item name and the percentage for price problems", () => {
    const d = { type: "price_variance", sku: "ST-BEAM-6", message: "ST-BEAM-6: billed $441.00 vs PO $420.00 (+5%…)" };
    expect(describeProblem(d, names, [line({ priceVariancePct: 5 })])).toBe("Steel I-beam 6m billed 5% over the agreed price");
    expect(describeProblem(d, names, [line({ priceVariancePct: -3 })])).toBe("Steel I-beam 6m billed 3% under the agreed price");
  });

  it("explains each kind of quantity problem", () => {
    const d = { type: "quantity_variance", sku: "ST-BEAM-6", message: "raw" };
    expect(describeProblem(d, names, [line({ poQty: null })])).toBe("Steel I-beam 6m wasn't on our order");
    expect(describeProblem(d, names, [line({ invoiceQty: 12 })])).toBe("Steel I-beam 6m: billed 2 more than ordered");
    expect(describeProblem(d, names, [line({ receivedQty: 8 })])).toBe("Steel I-beam 6m: billed 2 more than arrived");
  });

  it("falls back to the product code when the name is unknown", () => {
    const d = { type: "price_variance", sku: "X-1", message: "raw" };
    expect(describeProblem(d, {}, [{ ...line({ priceVariancePct: 4 }), sku: "X-1" }])).toBe("X-1 billed 4% over the agreed price");
  });

  it.each(Object.keys(PROBLEM))("has a plain sentence for %s without line details", (type) => {
    expect(describeProblem({ type, message: "raw technical text" })).toBe(PROBLEM[type]);
  });

  it("falls back to the raw message for an unknown type", () => {
    expect(describeProblem({ type: "something_new", message: "raw technical text" })).toBe("raw technical text");
  });
});
