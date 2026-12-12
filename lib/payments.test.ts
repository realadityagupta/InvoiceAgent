import { describe, expect, it } from "vitest";
import { parsePaymentForm } from "./payments";
import { mailtoHref, queryMessage, remittanceMessage } from "./supplier-message";

const now = new Date("2026-12-12T10:00:00Z");
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

describe("parsePaymentForm", () => {
  it("accepts a bank transfer with a reference", () => {
    expect(parsePaymentForm(form({ paidOn: "2026-12-12", method: "bank_transfer", reference: " UTR 123 ", note: "" }), now))
      .toEqual({ payment: { paidOn: "2026-12-12", method: "bank_transfer", reference: "UTR 123", note: null } });
  });
  it("lets cash go without a reference", () => {
    expect("payment" in parsePaymentForm(form({ paidOn: "2026-12-11", method: "cash", reference: "" }), now)).toBe(true);
  });
  it.each([
    [{ paidOn: "2026-12-20", method: "upi", reference: "1" }, "future"],
    [{ paidOn: "2026-02-30", method: "upi", reference: "12" }, "date you paid"],
    [{ paidOn: "2026-12-12", method: "bitcoin", reference: "12" }, "how you paid"],
    [{ paidOn: "2026-12-12", method: "cheque", reference: "" }, "cheque number"],
  ])("rejects %j", (o, msg) => {
    const r = parsePaymentForm(form(o), now);
    expect("error" in r && r.error).toContain(msg);
  });
});

describe("supplier messages", () => {
  const bill = { supplierName: "Brightline", supplierEmail: "billing@brightline.example", invoiceNumber: "INV-B-310", poNumber: "PO-2026-001", sender: "Aditya Gupta" };
  it("lists each problem in a query", () => {
    const m = queryMessage({ ...bill, totalCents: 545_000, issues: ["CH-ERG-03: billed 13 but only 12 received."] });
    expect(m.subject).toBe("Query on invoice INV-B-310 / PO-2026-001");
    expect(m.body).toContain("• CH-ERG-03: billed 13 but only 12 received.");
    expect(m.body).toContain("$5,450.00");
    expect(m.body.endsWith("Aditya Gupta")).toBe(true);
  });
  it("gives amount, date, method and reference in a remittance", () => {
    const m = remittanceMessage({ ...bill, amountCents: 545_000, paidOn: "2026-12-12", method: "Bank transfer", reference: "UTR99" });
    expect(m.body).toMatch(/Amount: \$5,450\.00[\s\S]*Paid on: 2026-12-12[\s\S]*Method: Bank transfer[\s\S]*Reference: UTR99/);
    expect(mailtoHref(m)).toMatch(/^mailto:billing%40brightline\.example\?subject=Payment%20sent/);
  });
});

import { issuesFor } from "./supplier-message";
describe("issuesFor", () => {
  it("uses match findings, drops jargon, and adds plain lines for other problems", () => {
    const out = issuesFor(["price_variance", "duplicate_invoice"], [
      { type: "price_variance", message: "CH-1: billed $550.00 vs PO $500.00 (+10%, tolerance ±2%)." },
      { type: "missing_goods_receipt", message: "No goods receipt exists for this PO: nothing has been recorded as delivered." },
    ]);
    expect(out).toEqual([
      "CH-1: billed $550.00 vs our order $500.00 (+10%).",
      "This invoice number appears to have been billed to us before.",
      "We have no record of receiving these goods yet. Please share the delivery note.",
    ]);
  });
});
