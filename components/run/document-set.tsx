"use client";
import { useState } from "react";
import { ClipboardList, FileText, ShieldExclamationPoint, Truck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import type { MatchResult } from "./types";

type Row = { sku: string; name: string; qty: number; price?: number };
type Doc = { title: string; Icon: LucideIcon; number?: string; date?: string; rows: Row[] | null; missing: string };
export type DocsData = {
  invoice?: { invoiceNumber: string; invoiceDate: string; lines: { sku: string; description: string; qty: number; unitPrice: number }[]; containsInstructions?: boolean } | null;
  po?: { found: boolean; po: { poNumber: string; lines: { sku: string; description: string; qty: number; unitPrice: number }[] } | null } | null;
  delivery?: { found: boolean; receipts: { grnNumber: string; receivedAt: string }[]; receivedBySku: { sku: string; qtyReceived: number }[] } | null;
};
type Scan = "invoice" | "po" | "delivery";

/**
 * The three papers the check compares, side by side. Hover an item and it lights up on all three;
 * once compared, the wrong values get a red pen circle on the invoice.
 */
export function DocumentSet({ data, match, scanning }: { data: DocsData; match?: MatchResult; scanning: Scan[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const names = Object.fromEntries([...(data.po?.po?.lines ?? []), ...(data.invoice?.lines ?? [])].map((l) => [l.sku, l.description]));
  const byLine = new Map(match?.lines.map((l) => [l.sku, l]));

  const docs: (Doc & { key: Scan })[] = [
    {
      key: "po", title: "What we ordered", Icon: ClipboardList, number: data.po?.po?.poNumber,
      rows: data.po?.po?.lines.map((l) => ({ sku: l.sku, name: l.description, qty: l.qty, price: l.unitPrice })) ?? null,
      missing: data.po && !data.po.found ? "No such order" : "Not looked up yet",
    },
    {
      key: "delivery", title: "What arrived", Icon: Truck, number: data.delivery?.receipts[0]?.grnNumber, date: data.delivery?.receipts[0]?.receivedAt?.slice(0, 10),
      rows: data.delivery?.found ? data.delivery.receivedBySku.map((r) => ({ sku: r.sku, name: names[r.sku] ?? r.sku, qty: r.qtyReceived })) : null,
      missing: data.delivery && !data.delivery.found ? "Nothing recorded as delivered" : "Not looked up yet",
    },
    {
      key: "invoice", title: "What they billed", Icon: FileText, number: data.invoice?.invoiceNumber, date: data.invoice?.invoiceDate,
      rows: data.invoice?.lines.map((l) => ({ sku: l.sku, name: l.description, qty: l.qty, price: l.unitPrice })) ?? null,
      missing: "Not read yet",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3" onMouseLeave={() => setHover(null)}>
      {docs.map((d, i) => {
        const failed = d.rows == null && d.missing !== "Not looked up yet" && d.missing !== "Not read yet";
        return (
          <div
            key={d.key}
            className={cn(
              "relative animate-rise overflow-hidden rounded-sm bg-[#faf8ee] p-3 text-neutral-900 shadow-[0_1px_3px_rgb(0_0_0/0.12),0_6px_16px_rgb(0_0_0/0.05)] transition-transform",
              i === 0 && "sm:-rotate-1", i === 2 && "sm:rotate-1",
              failed && "ring-2 ring-red-300",
            )}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            {scanning.includes(d.key) && (
              <span aria-hidden className="pointer-events-none absolute inset-x-0 h-8 animate-scan bg-gradient-to-b from-transparent via-blue-400/25 to-transparent" />
            )}
            <div className="mb-2 flex items-start justify-between gap-2 border-b border-neutral-300 pb-2">
              <p className="flex items-center gap-1.5 text-xs font-bold"><d.Icon className="size-3.5" /> {d.title}</p>
              {d.key === "invoice" && data.invoice?.containsInstructions && (
                <span title="This bill tried to give the AI orders. They were ignored." className="text-amber-600"><ShieldExclamationPoint className="size-4" /></span>
              )}
            </div>
            <p className="mb-2 h-4 text-[11px] text-neutral-500">{[d.number, d.date].filter(Boolean).join(" · ")}</p>

            {d.rows == null ? (
              <p className={cn("py-4 text-center text-xs", failed ? "font-medium text-red-600" : "text-neutral-400")}>{d.missing}</p>
            ) : (
              <ul className="space-y-0.5">
                {d.rows.map((r) => {
                  const m = byLine.get(r.sku);
                  const priceBad = d.key === "invoice" && m?.status === "price_variance";
                  const qtyBad = d.key === "invoice" && m != null && (m.poQty == null || m.invoiceQty > m.poQty || (m.receivedQty != null && m.invoiceQty > m.receivedQty));
                  return (
                    <li
                      key={r.sku}
                      onMouseEnter={() => setHover(r.sku)}
                      className={cn("rounded px-1 py-1 text-xs transition-colors", hover === r.sku && "bg-blue-100/70")}
                    >
                      <span className="block truncate" title={r.name}>{r.name}</span>
                      <span className="tabular-nums text-neutral-600">
                        <Mark on={qtyBad}>{r.qty}</Mark>
                        {r.price != null && <> × <Mark on={priceBad}>{usd(r.price)}</Mark></>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A red pen circle drawn around a wrong value. */
function Mark({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <span className="relative inline-block font-semibold text-red-700">
      {children}
      <svg aria-hidden viewBox="0 0 100 40" preserveAspectRatio="none" className="draw-circle pointer-events-none absolute -inset-x-1.5 -inset-y-1 h-[calc(100%+8px)] w-[calc(100%+12px)] overflow-visible text-red-500">
        <path d="M8 22 C 6 6, 92 2, 95 18 S 30 40, 6 26" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" pathLength={1} />
      </svg>
    </span>
  );
}
