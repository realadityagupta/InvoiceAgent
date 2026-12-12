import { parseInvoiceText } from "@/lib/invoice-text";
import { cn } from "@/lib/utils";

/** The supplier's bill drawn like a printed invoice, so it can be read at a glance. */
export function InvoicePaper({ raw }: { raw: string }) {
  const inv = parseInvoiceText(raw);
  return (
    <div className="rounded-sm bg-[#faf8ee] px-4 py-8 text-neutral-900 shadow-[0_1px_3px_rgb(0_0_0/0.12),0_8px_24px_rgb(0_0_0/0.06)] sm:px-10 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h3 className="text-6xl font-black leading-none tracking-tighter sm:text-7xl">Invoice</h3>
        {inv && (
          <div className="text-right text-sm">
            {inv.date && <p>{inv.date}</p>}
            {inv.number && <p className="font-bold">Invoice No. {inv.number}</p>}
          </div>
        )}
      </div>

      {!inv ? (
        <pre className="mt-8 whitespace-pre-wrap border-t border-neutral-400 pt-6 font-sans text-sm leading-relaxed">{raw}</pre>
      ) : (
        <>
          <div className="mt-8 grid gap-6 border-y border-neutral-400 py-6 text-sm sm:grid-cols-2">
            <div>
              <p className="mb-1 font-bold">From:</p>
              <p className="text-base">{inv.from ?? "Unknown supplier"}</p>
            </div>
            <div className="sm:text-right">
              <p className="mb-1 font-bold">Our order (PO):</p>
              <p className={cn("text-base", !inv.po && "italic text-neutral-500")}>{inv.po ?? "Not given"}</p>
            </div>
            {inv.extra.length > 0 && <div className="text-neutral-600 sm:col-span-2">{inv.extra.map((e, i) => <p key={i}>{e}</p>)}</div>}
          </div>

          <div className="mt-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-neutral-400 text-left">
                <th className="py-3 font-bold">Description</th>
                <th className="py-3 text-center font-bold">Unit price</th>
                <th className="py-3 text-center font-bold">Qty</th>
                <th className="py-3 text-right font-bold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i} className="border-b border-neutral-400">
                  <td className="py-3">
                    <span className="text-base">{l.description}</span>
                    {l.sku && <span className="block text-xs text-neutral-500">{l.sku}</span>}
                  </td>
                  <td className="py-3 text-center tabular-nums">{l.unit}</td>
                  <td className="py-3 text-center tabular-nums">{l.qty}</td>
                  <td className="py-3 text-right tabular-nums">{l.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          {inv.totals.length > 0 && (
            <dl className="ml-auto mt-4 w-full max-w-64 text-sm">
              {inv.totals.map((t, i) => {
                const last = i === inv.totals.length - 1;
                return (
                  <div key={i} className={cn("flex justify-between py-2", last && "mt-1 border-t border-neutral-400 pt-3 text-base font-bold")}>
                    <dt className="font-bold">{t.label}</dt>
                    <dd className="tabular-nums">{t.value}</dd>
                  </div>
                );
              })}
            </dl>
          )}

          {inv.notes && (
            <div className="mt-8 border-t border-neutral-400 pt-6 text-sm">
              <p className="mb-1 font-bold">Notes</p>
              <p className="text-neutral-700">{inv.notes}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
