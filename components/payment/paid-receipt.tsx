import { BadgeCheck, CalendarDays, Hash, Landmark, StickyNote } from "lucide-react";
import { usd } from "@/lib/ui-text";

/** The record of a payment, like a small stamped receipt. */
export function PaidReceipt({ amountCents, paidOn, method, reference, note }: { amountCents: number; paidOn: string; method: string; reference: string; note: string | null }) {
  const rows = [
    { Icon: CalendarDays, label: "Paid on", value: paidOn },
    { Icon: Landmark, label: "Method", value: method },
    ...(reference ? [{ Icon: Hash, label: "Reference", value: reference, mono: true }] : []),
    ...(note ? [{ Icon: StickyNote, label: "Note", value: note }] : []),
  ];
  return (
    <section className="animate-pop relative overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 sm:p-6">
      <BadgeCheck aria-hidden className="absolute -top-6 -right-6 size-32 rotate-12 text-emerald-100" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm"><BadgeCheck className="size-5" /></span>
          <div>
            <h2 className="font-semibold">Paid</h2>
            <p className="text-xs text-slate-500">This bill is settled. Nothing else to do.</p>
          </div>
        </div>
        <p className="text-2xl font-bold tracking-tight text-emerald-800 tabular-nums">{usd(amountCents / 100)}</p>
      </div>
      <dl className="relative mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map(({ Icon, label, value, ...r }) => (
          <div key={label} className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-sm ring-1 ring-emerald-100">
            <Icon className="size-4 shrink-0 text-emerald-600" />
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className={"ml-auto truncate font-medium" + ("mono" in r ? " font-mono" : "")}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
