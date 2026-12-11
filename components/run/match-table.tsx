import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { MatchResult } from "./types";

const usd = (n: number | null) => (n == null ? "-" : `$${n.toFixed(2)}`);

/** Rendered from the three_way_match tool output (generative UI). */
export function MatchTable({ result }: { result: MatchResult }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead className="text-right">Qty inv / PO / recv</TableHead>
              <TableHead className="text-right">Price inv / PO</TableHead>
              <TableHead className="text-right">Var.</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.lines.map((l) => {
              const bad = l.status !== "ok";
              return (
                <TableRow key={l.sku} className={cn(bad && "bg-red-50")}>
                  <TableCell className="font-mono text-xs">{l.sku}</TableCell>
                  <TableCell className="text-right">{l.invoiceQty} / {l.poQty ?? "-"} / {l.receivedQty ?? "-"}</TableCell>
                  <TableCell className="text-right">{usd(l.invoicePrice)} / {usd(l.poPrice)}</TableCell>
                  <TableCell className={cn("text-right", bad && "font-semibold text-red-700")}>
                    {l.priceVariancePct == null ? "-" : `${l.priceVariancePct > 0 ? "+" : ""}${l.priceVariancePct}%`}
                  </TableCell>
                  <TableCell className={cn("text-xs", bad ? "text-red-700" : "text-emerald-700")}>{l.status.replaceAll("_", " ")}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-slate-500">
        Totals {result.totalsOk ? "✓" : "✗"} · Tax {result.taxOk ? "✓" : "✗"} · Tolerance ±{result.tolerances.pricePct}% price, exact qty
      </p>
      <DiscrepancyList items={result.discrepancies} />
    </div>
  );
}

export function DiscrepancyList({ items }: { items: { type: string; message: string }[] }) {
  if (!items.length) return <p className="text-sm text-emerald-700">No discrepancies.</p>;
  return (
    <ul className="space-y-1">
      {items.map((d, i) => (
        <li key={i} className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm">
          <span className="mr-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-800">{d.type.replaceAll("_", " ")}</span>
          {d.message}
        </li>
      ))}
    </ul>
  );
}
