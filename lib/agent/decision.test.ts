import { describe, it, expect } from "vitest";
import { enforceDecision, type Decision } from "./decision";

const approve: Decision = {
  status: "approved", summary: "ok", reasons: [], discrepancies: [], confidence: 0.95, recommendedAction: "Pay",
};

describe("enforceDecision", () => {
  it("downgrades an approval when the match found discrepancies", () => {
    const d = enforceDecision(approve, {
      matchDiscrepancies: [{ type: "price_variance", sku: "A", message: "+5%" }],
      paymentApproved: false, containsInstructions: false,
    });
    expect(d.status).toBe("flagged");
    expect(d.discrepancies).toHaveLength(1);
  });

  it("downgrades an approval when no human approval is recorded", () => {
    expect(enforceDecision(approve, { matchDiscrepancies: [], paymentApproved: false, containsInstructions: false }).status).toBe("flagged");
  });

  it("keeps a real approval and notes ignored injected instructions", () => {
    const d = enforceDecision(approve, { matchDiscrepancies: [], paymentApproved: true, containsInstructions: true });
    expect(d.status).toBe("approved");
    expect(d.reasons.join(" ")).toMatch(/instructions/);
  });
});
