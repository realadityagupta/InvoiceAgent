// Plain-English wording for the UI, kept in one place so every screen says the same thing.

export type Tone = "gray" | "blue" | "amber" | "green" | "red" | "orange" | "purple";

export const STATUS: Record<string, { label: string; tone: Tone }> = {
  new: { label: "Not checked yet", tone: "gray" },
  processing: { label: "Checking…", tone: "blue" },
  running: { label: "Checking…", tone: "blue" },
  awaiting_approval: { label: "Needs your approval", tone: "amber" },
  approved: { label: "Approved for payment", tone: "green" },
  completed: { label: "Done", tone: "green" },
  flagged: { label: "Problem found", tone: "red" },
  clarification_requested: { label: "Asked supplier to fix", tone: "orange" },
  held: { label: "On hold", tone: "purple" },
  stopped: { label: "Stopped", tone: "gray" },
  failed: { label: "Something went wrong", tone: "red" },
  step_limit: { label: "Didn't finish", tone: "red" },
};

export const statusText = (s: string) => STATUS[s] ?? { label: s.replaceAll("_", " "), tone: "gray" as Tone };

/** Headline for each kind of problem the match can find. */
export const PROBLEM: Record<string, string> = {
  price_variance: "Charged more than the agreed price",
  quantity_variance: "Billed for more items than ordered or received",
  duplicate_invoice: "Looks like a bill we've already received",
  unknown_vendor: "We don't know this supplier",
  missing_po: "No matching purchase order",
  missing_goods_receipt: "Nothing has been recorded as delivered",
  total_mismatch: "The totals don't add up",
  tax_mismatch: "The tax amount is wrong",
};

export const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One readable sentence per audit-log event. */
export function auditSentence(action: string, invoiceId: number | null, details: Record<string, unknown> | null): string {
  const inv = invoiceId ? `invoice #${invoiceId}` : "an invoice";
  switch (action) {
    case "run_started": return `Started checking ${inv}`;
    case "extracted": return `Agent read ${inv}${details?.containsInstructions ? " (it contained hidden instructions to the AI, which were ignored)" : ""}`;
    case "flagged": return `Agent set ${inv} aside for review`;
    case "clarification_drafted": return `Agent drafted a message to the supplier about ${inv}`;
    case "payment_approved": return `Payment of ${usd(Number(details?.amount ?? 0))} approved for ${inv}`;
    case "payment_rejected": return `Payment for ${inv} rejected${details?.reason ? `: "${details.reason}"` : ""}`;
    case "run_completed": return `Agent finished checking ${inv}`;
    case "run_awaiting_approval": return `Agent is waiting for approval on ${inv}`;
    case "run_stopped": return `Check of ${inv} was stopped`;
    case "run_failed": return `Check of ${inv} failed`;
    case "run_step_limit": return `Check of ${inv} hit the step limit`;
    case "invoice_pasted": return `A new invoice was pasted (${inv})`;
    case "demo_reset": return "Demo data was reset";
    default: return action.replaceAll("_", " ");
  }
}
