import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import type { MatchResult } from "./types";

function lineResult(l: MatchResult["lines"][number]) {
  if (l.status === "ok") return "Matches";
  if (l.status === "not_on_po") return "Not on the order";
  if (l.status === "price_variance") return `Price ${l.priceVariancePct! > 0 ? "+" : ""}${l.priceVariancePct}% vs agreed`;
  if (l.poQty != null && l.invoiceQty > l.poQty) return `Billed ${l.invoiceQty - l.poQty} more than ordered`;
  if (l.receivedQty != null && l.invoiceQty > l.receivedQty) return `Billed ${l.invoiceQty - l.receivedQty} more than received`;
  return "Quantity differs";
}

/** Ordered vs received vs billed, one row per item. Built from the three_way_match result. */
export function ComparisonTable({ result, names }: { result: MatchResult; names: Record<string, string> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-slate-500">
            <th className="py-2 pr-3 font-medium">Item</th>
            <th className="py-2 pr-3 font-medium">Ordered</th>
            <th className="py-2 pr-3 font-medium">Received</th>
            <th className="py-2 pr-3 font-medium">Billed</th>
            <th className="py-2 font-medium">Result</th>
          </tr>
        </thead>
        <tbody>
          {result.lines.map((l) => {
            const bad = l.status !== "ok";
            return (
              <tr key={l.sku} className={cn("border-b last:border-0", bad && "bg-red-50")}>
                <td className="py-2 pr-3">{names[l.sku] ?? l.sku}</td>
                <td className="py-2 pr-3">{l.poQty != null ? `${l.poQty} × ${usd(l.poPrice!)}` : "-"}</td>
                <td className="py-2 pr-3">{l.receivedQty ?? "-"}</td>
                <td className={cn("py-2 pr-3", bad && "font-semibold")}>{l.invoiceQty} × {usd(l.invoicePrice)}</td>
                <td className={cn("py-2", bad ? "font-medium text-red-700" : "text-emerald-700")}>{bad ? "✗ " : "✓ "}{lineResult(l)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">
        Rules: price may differ by up to {result.tolerances.pricePct}% · quantities must match exactly · totals and tax must add up
        ({result.totalsOk ? "✓ totals" : "✗ totals"}, {result.taxOk ? "✓ tax" : "✗ tax"}).
      </p>
    </div>
  );
}
