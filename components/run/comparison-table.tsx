import { Check, ClipboardList, FileText, Truck, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import type { MatchResult } from "./types";

type Line = MatchResult["lines"][number];

function lineResult(l: Line): string {
  if (l.status === "ok") return "Matches";
  if (l.status === "not_on_po") return "Not on our order";
  if (l.status === "price_variance") return `${Math.abs(l.priceVariancePct!)}% ${l.priceVariancePct! > 0 ? "over" : "under"} price`;
  if (l.poQty != null && l.invoiceQty > l.poQty) return `${l.invoiceQty - l.poQty} more than ordered`;
  if (l.receivedQty != null && l.invoiceQty > l.receivedQty) return `${l.invoiceQty - l.receivedQty} more than arrived`;
  return "Quantity differs";
}

/** What we'd pay on this line beyond what we agreed to and actually got. */
function overpay(l: Line): number {
  if (l.poQty == null || l.poPrice == null) return l.invoiceQty * l.invoicePrice;
  const fairQty = Math.min(l.invoiceQty, l.poQty, l.receivedQty ?? l.invoiceQty);
  return Math.max(0, l.invoiceQty * l.invoicePrice - fairQty * Math.min(l.invoicePrice, l.poPrice));
}

const signed = (n: number) => `${n > 0 ? "+" : "−"}${usd(Math.abs(n))}`;

function Head({ Icon, title, doc }: { Icon: LucideIcon; title: string; doc?: string | null }) {
  return (
    <th className="px-3 py-2 text-left font-normal">
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600"><Icon className="size-3.5 text-slate-400" /> {title}</span>
      {doc && <span className="block text-[11px] text-slate-400">{doc}</span>}
    </th>
  );
}

/** Ordered vs arrived vs billed, one row per item. Matching values fade back; only the differences stand out. */
export function ComparisonTable({
  result, names, docs,
}: {
  result: MatchResult;
  names: Record<string, string>;
  docs: { po?: string | null; delivery?: string | null; invoice?: string | null };
}) {
  const extra = result.lines.reduce((a, l) => a + overpay(l), 0);
  // Each row ticks in left to right (ordered → arrived → billed → result), one row after another.
  const at = (row: number, col: number) => ({ animationDelay: `${row * 350 + col * 120}ms` });

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-3 text-left text-xs font-medium text-slate-600">Item</th>
              <Head Icon={ClipboardList} title="Ordered" doc={docs.po} />
              <Head Icon={Truck} title="Arrived" doc={docs.delivery} />
              <Head Icon={FileText} title="Billed" doc={docs.invoice} />
              <th className="py-2 pl-3 text-left text-xs font-medium text-slate-600">Result</th>
            </tr>
          </thead>
          <tbody>
            {result.lines.map((l, r) => {
              const bad = l.status !== "ok";
              const priceOff = l.poPrice != null && l.status === "price_variance";
              const qtyOff = l.poQty == null || l.invoiceQty > l.poQty || (l.receivedQty != null && l.invoiceQty > l.receivedQty);
              const short = l.receivedQty != null && l.poQty != null && l.receivedQty < l.poQty;
              const lineExtra = overpay(l);
              return (
                <tr key={l.sku} className={cn("border-b align-top last:border-0", bad && "bg-red-50/50")}>
                  <td className="py-3 pr-3">
                    <span className="block font-medium">{names[l.sku] ?? l.sku}</span>
                    <span className="text-[11px] text-slate-400">{l.sku}</span>
                  </td>
                  <td className="animate-rise px-3 py-3 tabular-nums text-slate-400" style={at(r, 0)}>
                    {l.poQty != null ? `${l.poQty} × ${usd(l.poPrice!)}` : <span className="text-red-600">Not ordered</span>}
                  </td>
                  <td className={cn("animate-rise px-3 py-3 tabular-nums", short || l.receivedQty == null ? "text-red-600" : "text-slate-400")} style={at(r, 1)}>
                    {l.receivedQty ?? "Nothing"}
                  </td>
                  <td className="animate-rise px-3 py-3 tabular-nums" style={at(r, 2)}>
                    <span className={cn(!bad && "text-slate-400")}>
                      <span className={cn(qtyOff && "rounded bg-red-100 px-1 font-semibold text-red-700")}>{l.invoiceQty}</span>
                      {" × "}
                      <span className={cn(priceOff && "rounded bg-red-100 px-1 font-semibold text-red-700")}>{usd(l.invoicePrice)}</span>
                    </span>
                    {priceOff && (
                      <span className="mt-0.5 block text-[11px] text-red-600">
                        {signed(l.invoicePrice - l.poPrice!)} each ({l.priceVariancePct! > 0 ? "+" : ""}{l.priceVariancePct}%)
                      </span>
                    )}
                  </td>
                  <td className="py-3 pl-3">
                    <span className={cn("inline-flex animate-pop items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", bad ? "bg-red-100 text-red-800" : "bg-emerald-50 text-emerald-700")} style={at(r, 3)}>
                      {bad ? <X className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}
                      {lineResult(l)}
                    </span>
                    {lineExtra > 0 && <span className="mt-0.5 block text-[11px] text-red-600">{usd(lineExtra)} extra</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        {extra > 0 ? (
          <p className="text-sm">Paying this bill as sent would cost <b className="text-red-700">{usd(extra)}</b> more than it should.</p>
        ) : (
          <p className="text-sm text-emerald-700">Every line matches what we ordered and what arrived.</p>
        )}
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <Rule>Price within ±{result.tolerances.pricePct}%</Rule>
          <Rule>Exact quantities</Rule>
          <Rule ok={result.totalsOk}>Totals add up</Rule>
          <Rule ok={result.taxOk}>Tax correct</Rule>
        </div>
      </div>
    </div>
  );
}

/** A rule the check applies. Without `ok` it's just stated; with it, it shows pass or fail. */
function Rule({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5", ok === false ? "border-red-200 bg-red-50 text-red-700" : "text-slate-500")}>
      {ok === true && <Check className="size-3 text-emerald-600" />}
      {ok === false && <X className="size-3" />}
      {children}
    </span>
  );
}
