"use client";
import { useActionState, useState } from "react";
import { Banknote, CalendarDays, CircleAlert, CreditCard, Hash, Landmark, LoaderCircle, MoreHorizontal, NotebookPen, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import { PAY_METHODS, type PayMethod } from "@/lib/payments";
import { markPaid } from "@/app/invoices/actions";

const ICON: Record<PayMethod, React.ElementType> = { bank_transfer: Landmark, upi: Smartphone, card: CreditCard, cheque: NotebookPen, cash: Wallet, other: MoreHorizontal };
const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pr-3 pl-9 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Shown on an approved bill: pay it in your bank or app, then record the payment here. */
export function PayPanel({ invoiceId, amountCents, supplierName }: { invoiceId: number; amountCents: number; supplierName: string }) {
  const [state, action, pending] = useActionState(markPaid.bind(null, invoiceId), null);
  const [method, setMethod] = useState<PayMethod>("bank_transfer");
  const [day, setDay] = useState(today);
  const m = PAY_METHODS[method];

  return (
    <section className="animate-rise rounded-3xl border border-emerald-200 bg-white p-5 shadow-[0_8px_30px_rgb(15_23_42/0.05)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Banknote className="size-4" /></span>
          <div>
            <p className="text-xs font-medium text-emerald-700">Next step</p>
            <h2 className="font-semibold">Pay {supplierName}, then record it here</h2>
            <p className="text-xs text-slate-500">Send the money from your bank or app as usual. BillBot keeps the record and drafts the confirmation.</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tracking-tight tabular-nums">{usd(amountCents / 100)}</p>
          <p className="text-xs text-slate-400">approved amount</p>
        </div>
      </div>

      <form action={action} className="mt-5 space-y-4">
        <input type="hidden" name="method" value={method} />
        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-600">How did you pay?</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Payment method">
            {(Object.keys(PAY_METHODS) as PayMethod[]).map((k) => {
              const Icon = ICON[k];
              const on = k === method;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMethod(k)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm transition",
                    on ? "bg-slate-900 text-white shadow-sm" : "bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100",
                  )}
                >
                  <Icon className="size-3.5" /> {PAY_METHODS[k].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">Paid on</span>
            <span className="relative block">
              <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input name="paidOn" type="date" required value={day} max={today()} onChange={(e) => setDay(e.target.value)} className={field} />
            </span>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">{m.ref}</span>
            <span className="relative block">
              <Hash className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input key={method} name="reference" required={m.needsRef} maxLength={60} placeholder={m.placeholder} className={cn(field, "font-mono")} />
            </span>
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs font-medium text-slate-600">Note <span className="font-normal text-slate-400">(optional, only for you)</span></span>
            <input name="note" maxLength={200} placeholder="e.g. paid from the main account" className={cn(field, "pl-3")} />
          </label>
        </div>

        {state?.error && (
          <p role="alert" className="animate-rise flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" /> {state.error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={pending} className="h-10 bg-emerald-600 px-4 hover:bg-emerald-700">
            {pending ? <><LoaderCircle className="size-4 animate-spin" /> Saving…</> : <><Banknote className="size-4" /> Mark as paid</>}
          </Button>
          <span className="text-xs text-slate-500">This records the payment. It doesn&apos;t move any money.</span>
        </div>
      </form>
    </section>
  );
}
