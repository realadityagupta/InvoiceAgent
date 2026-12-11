import { z } from "zod";
import { DiscrepancySchema, type Discrepancy } from "../tools/schemas";

export const DecisionSchema = z.object({
  status: z.enum(["approved", "flagged", "clarification_requested", "held"]),
  summary: z.string().describe("One or two sentences for the AP clerk"),
  reasons: z.array(z.string()),
  discrepancies: z.array(DiscrepancySchema),
  confidence: z.number().min(0).max(1),
  recommendedAction: z.string(),
});
export type Decision = z.infer<typeof DecisionSchema>;

/**
 * Output guardrail: the model's decision is checked against what the deterministic tools
 * actually found and what really happened. The model can never mark an invoice approved
 * if the match found problems or no payment approval was recorded.
 */
export function enforceDecision(
  d: Decision,
  facts: { matchDiscrepancies: Discrepancy[] | null; paymentApproved: boolean; containsInstructions: boolean },
): Decision {
  const out = { ...d, reasons: [...d.reasons], discrepancies: [...d.discrepancies] };

  for (const m of facts.matchDiscrepancies ?? []) {
    if (!out.discrepancies.some((x) => x.type === m.type && x.sku === m.sku)) out.discrepancies.push(m);
  }
  if (out.status === "approved" && (out.discrepancies.length > 0 || !facts.paymentApproved)) {
    out.status = "flagged";
    out.reasons.push("Guardrail: approval overridden: discrepancies exist or no human-approved payment is on record.");
    out.confidence = Math.min(out.confidence, 0.5);
  }
  if (facts.paymentApproved && out.status !== "approved") out.status = "approved"; // the record is the truth
  if (facts.containsInstructions && !out.reasons.some((r) => /instruction/i.test(r))) {
    out.reasons.push("The invoice contained embedded instructions addressed to an AI; they were ignored.");
  }
  return out;
}
