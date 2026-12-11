// The maths behind the "Ordered vs. arrived vs. billed" table, kept apart from the UI so it can be tested.
import type { ToolOutput } from "./tools/schemas";

export type MatchLine = ToolOutput<"three_way_match">["lines"][number];

/** No delivery record at all: the match marks the line "ok" (nothing to compare), but nothing arrived. */
export const undelivered = (l: MatchLine) => l.receivedQty == null;

/** The short verdict in the Result column. */
export function lineResult(l: MatchLine): string {
  if (l.status === "ok") return undelivered(l) ? "Not delivered" : "Matches";
  if (l.status === "not_on_po") return "Not on our order";
  if (l.status === "price_variance") return `${Math.abs(l.priceVariancePct!)}% ${l.priceVariancePct! > 0 ? "over" : "under"} price`;
  if (l.poQty != null && l.invoiceQty > l.poQty) return `${l.invoiceQty - l.poQty} more than ordered`;
  if (l.receivedQty != null && l.invoiceQty > l.receivedQty) return `${l.invoiceQty - l.receivedQty} more than arrived`;
  return "Quantity differs";
}

/** What we'd pay on this line beyond what we agreed to and actually got. */
export function overpay(l: MatchLine): number {
  if (l.poQty == null || l.poPrice == null) return l.invoiceQty * l.invoicePrice;
  const fairQty = Math.min(l.invoiceQty, l.poQty, l.receivedQty ?? 0);
  return Math.max(0, l.invoiceQty * l.invoicePrice - fairQty * Math.min(l.invoicePrice, l.poPrice));
}
