// The four steps a check goes through, in kid-simple words. Shared by the inbox and the invoice page.
export type StageKey = "read" | "find" | "compare" | "decide";

export const STAGES: { key: StageKey; title: string; busy: string; explain: string }[] = [
  { key: "read", title: "Read the bill", busy: "Reading the bill", explain: "I read who sent it, what's on it and the total." },
  { key: "find", title: "Find the order", busy: "Finding our order", explain: "I look up the supplier, what we ordered and what arrived." },
  { key: "compare", title: "Compare", busy: "Comparing everything", explain: "Ordered vs. delivered vs. billed: do they match?" },
  { key: "decide", title: "Decide", busy: "Making a decision", explain: "Pay it (with your OK), or ask for a fix." },
];

export const TOOL_STAGE: Record<string, StageKey> = {
  extract_invoice: "read",
  get_vendor: "find",
  get_purchase_order: "find",
  get_goods_receipt: "find",
  check_duplicate: "find",
  three_way_match: "compare",
  flag_invoice: "decide",
  request_vendor_clarification: "decide",
  approve_payment: "decide",
  submit_decision: "decide",
};

export const stageIndex = (k: StageKey) => STAGES.findIndex((s) => s.key === k);

/** Which stage is being worked on, given the last tool that finished (null = none yet). */
export function currentStageAfter(lastTool: string | null): number {
  if (!lastTool) return 0;
  if (lastTool === "extract_invoice") return 1;
  if (lastTool === "three_way_match") return 3;
  return stageIndex(TOOL_STAGE[lastTool] ?? "read");
}

/** "Acme Steel INV-1042 (demo)" → name, number and the hint in brackets. */
export function parseLabel(label: string) {
  const m = label.match(/^(.*?)\s+(INV-\S+)\s*(?:\((.*)\))?\s*$/);
  return m ? { name: m[1], number: m[2], hint: m[3] ?? null } : { name: label, number: null, hint: null };
}
