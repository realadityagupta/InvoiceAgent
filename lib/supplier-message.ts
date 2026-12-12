// Ready-to-send messages to a supplier, built from checked facts only (no AI text), so they never
// say anything the check didn't find. BillBot never sends them: the user copies or opens them in email.
import { usd } from "./ui-text";

export type SupplierMessage = { kind: "query" | "remittance"; to: string; subject: string; body: string };

type Bill = { supplierName: string; supplierEmail?: string | null; invoiceNumber: string; poNumber?: string | null; sender: string };

const ref = (b: Bill) => `invoice ${b.invoiceNumber}${b.poNumber ? ` (our order ${b.poNumber})` : ""}`;
const signOff = (sender: string) => `Thank you,\n${sender}`;

/** For a bill with problems: what is wrong, and what we need from them to pay it. */
export function queryMessage(b: Bill & { totalCents: number | null; issues: string[] }): SupplierMessage {
  const issues = b.issues.length ? b.issues : ["Some details on the invoice don't match our records."];
  const body = [
    `Hello ${b.supplierName} team,`,
    "",
    `Thank you for ${ref(b)}${b.totalCents != null ? ` for ${usd(b.totalCents / 100)}` : ""}. Before we can pay it, we need your help with the following:`,
    "",
    ...issues.map((i) => `• ${i}`),
    "",
    "Could you please send a corrected invoice or a credit note, or let us know if we have missed something? We will pay as soon as it is resolved.",
    "",
    signOff(b.sender),
  ].join("\n");
  return { kind: "query", to: b.supplierEmail ?? "", subject: `Query on invoice ${b.invoiceNumber}${b.poNumber ? ` / ${b.poNumber}` : ""}`, body };
}

/** For a paid bill: a remittance advice, so they can match the money to the invoice. */
export function remittanceMessage(b: Bill & { amountCents: number; paidOn: string; method: string; reference: string }): SupplierMessage {
  const body = [
    `Hello ${b.supplierName} team,`,
    "",
    `We have paid ${ref(b)}.`,
    "",
    `• Amount: ${usd(b.amountCents / 100)}`,
    `• Paid on: ${b.paidOn}`,
    `• Method: ${b.method}`,
    ...(b.reference ? [`• Reference: ${b.reference}`] : []),
    "",
    "Please mark the invoice as paid on your side. If the amount doesn't arrive within a few working days, reply to this email with the reference above.",
    "",
    signOff(b.sender),
  ].join("\n");
  return { kind: "remittance", to: b.supplierEmail ?? "", subject: `Payment sent: invoice ${b.invoiceNumber} (${usd(b.amountCents / 100)})`, body };
}

/** A mailto: link. Very long bodies are cut so email apps still open it. */
export function mailtoHref(m: SupplierMessage) {
  const body = m.body.length > 1800 ? `${m.body.slice(0, 1800)}\n…` : m.body;
  return `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(body)}`;
}

// Plain wording per problem type, for problems the item-by-item match doesn't describe itself.
const ISSUE_TEXT: Record<string, string> = {
  price_variance: "Some prices are higher than agreed on our order.",
  quantity_variance: "Some quantities don't match what we ordered or received.",
  duplicate_invoice: "This invoice number appears to have been billed to us before.",
  unknown_vendor: "We couldn't find your company in our supplier list. Please confirm your registered company name and tax ID.",
  missing_po: "We couldn't find the purchase order this invoice refers to. Please add our order number.",
  missing_goods_receipt: "We have no record of receiving these goods yet. Please share the delivery note.",
  total_mismatch: "The invoice total doesn't add up to its lines.",
  tax_mismatch: "The tax amount doesn't match the invoice lines.",
};

/**
 * The list of problems for a query: the item-by-item findings of the three-way match (computed, not
 * written by the AI), then plain sentences for any other problem type the check found.
 */
export function issuesFor(decisionTypes: string[], match: { type: string; message: string }[]): string[] {
  const out: string[] = [];
  const covered = new Set<string>();
  for (const m of match) {
    if (m.type === "missing_goods_receipt") continue; // the plain sentence below reads better
    out.push(m.message.replace(/,\s*tolerance [^)]*\)/, ")").replace(/\bPO\b/g, "our order"));
    covered.add(m.type);
  }
  for (const t of [...new Set([...decisionTypes, ...match.map((m) => m.type)])]) {
    if (!covered.has(t) && ISSUE_TEXT[t]) out.push(ISSUE_TEXT[t]);
  }
  return out;
}
