// Recording a payment that was made outside BillBot (bank, UPI, cheque…). Pure: easy to test.

export const PAY_METHODS = {
  bank_transfer: { label: "Bank transfer", ref: "UTR / transaction ref", placeholder: "e.g. HDFC0012345678", needsRef: true },
  upi: { label: "UPI", ref: "UPI reference", placeholder: "e.g. 412345678901", needsRef: true },
  card: { label: "Card", ref: "Card ref / last 4 digits", placeholder: "e.g. •••• 4242", needsRef: true },
  cheque: { label: "Cheque", ref: "Cheque number", placeholder: "e.g. 004512", needsRef: true },
  cash: { label: "Cash", ref: "Receipt no. (optional)", placeholder: "optional", needsRef: false },
  other: { label: "Other", ref: "Reference", placeholder: "How was it paid?", needsRef: true },
} as const;
export type PayMethod = keyof typeof PAY_METHODS;
export const isPayMethod = (m: string): m is PayMethod => Object.hasOwn(PAY_METHODS, m);

export type NewPayment = { paidOn: string; method: PayMethod; reference: string; note: string | null };

const DAY = 24 * 60 * 60 * 1000;
const clean = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

export function parsePaymentForm(form: FormData, now = new Date()): { payment: NewPayment } | { error: string } {
  const paidOn = clean(form.get("paidOn"));
  const at = new Date(`${paidOn}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== paidOn) return { error: "Choose the date you paid." };
  if (at.getTime() > now.getTime() + DAY) return { error: "The payment date can't be in the future." };
  if (at.getTime() < now.getTime() - 366 * DAY) return { error: "The payment date is more than a year ago." };

  const method = clean(form.get("method"));
  if (!isPayMethod(method)) return { error: "Choose how you paid." };
  const reference = clean(form.get("reference")).slice(0, 60);
  if (PAY_METHODS[method].needsRef && reference.length < 2) return { error: `Add the ${PAY_METHODS[method].ref.toLowerCase()}, so the payment can be traced.` };
  const note = clean(form.get("note")).slice(0, 200) || null;
  return { payment: { paidOn, method, reference, note } };
}
