"use client";
import { useActionState, useState } from "react";
import { CalendarDays, CircleAlert, Hash, LoaderCircle, Minus, PackageCheck, Plus, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FileFill } from "@/components/file-fill";
import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import { readDeliveryFile, recordDelivery } from "../actions";

type Item = { id: number; sku: string; description: string; qty: number; unitPriceCents: number; received: number; remaining: number };

const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pr-3 pl-9 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10";

const today = () => {
  const d = new Date(); // the user's own calendar day
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const n = (v: string | undefined) => Number(v) || 0;

export function RecordDelivery({ poId, poNumber, items, suggestedGrn, fullyDelivered }: {
  poId: number; poNumber: string; items: Item[]; suggestedGrn: string; fullyDelivered: boolean;
}) {
  const [state, action, pending] = useActionState(recordDelivery.bind(null, poId), null);
  const [got, setGot] = useState<Record<number, string>>({});
  const [day, setDay] = useState("");
  const [grn, setGrn] = useState(suggestedGrn);

  const allDue = () => Object.fromEntries(items.map((i) => [i.id, i.remaining ? String(i.remaining) : ""]));
  const reset = () => {
    setGot(allDue());
    setDay(today());
    setGrn(suggestedGrn);
  };
  const set = (id: number, v: number) => setGot((g) => ({ ...g, [id]: v > 0 ? String(Math.min(v, 9_999_999)) : "" }));
  const fillFromFile = async (fd: FormData) => {
    const r = await readDeliveryFile(poId, fd, today());
    if ("error" in r) return r;
    const p = r.prefill;
    setGot(Object.fromEntries(Object.entries(p.got))); // only what the note lists; the rest stays 0
    if (p.date) setDay(p.date);
    if (p.grnNumber) setGrn(p.grnNumber);
    return { notes: p.notes };
  };

  const units = items.reduce((s, i) => s + n(got[i.id]), 0);
  const value = items.reduce((s, i) => s + n(got[i.id]) * i.unitPriceCents, 0);
  const stillDue = items.reduce((s, i) => s + Math.max(i.remaining - n(got[i.id]), 0), 0);
  const itemsDue = items.filter((i) => i.remaining - n(got[i.id]) > 0).length;

  return (
    <Dialog onOpenChange={(open) => open && reset()}>
      <DialogTrigger render={<Button variant={fullyDelivered ? "outline" : "default"} />}>
        <Truck className="size-4" /> Record delivery
      </DialogTrigger>
      <DialogContent className="gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="border-b px-5 pt-5 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Truck className="size-4" /></span>
            Record a delivery <span className="font-mono text-sm font-medium text-slate-500">{poNumber}</span>
          </DialogTitle>
          <DialogDescription>Count what actually arrived. Anything missing stays due for a later delivery.</DialogDescription>
        </DialogHeader>

        <form action={action}>
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <FileFill title="Fill from the delivery note" hint="PDF or photo of the note or challan. You check it before saving." read={fillFromFile} />

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Delivery note no.</span>
                <span className="relative block">
                  <Hash className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                  <input name="grnNumber" required maxLength={40} value={grn} onChange={(e) => setGrn(e.target.value)} className={cn(field, "font-mono tracking-wide")} />
                </span>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Arrived on</span>
                <span className="relative block">
                  <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                  <input name="receivedAt" type="date" required value={day} max={today()} onChange={(e) => setDay(e.target.value)} className={field} />
                </span>
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">What arrived</span>
                <span className="flex gap-1 text-xs">
                  <button type="button" onClick={() => setGot(allDue())} className="rounded-full px-2 py-0.5 font-medium text-blue-700 transition hover:bg-blue-50">Everything due</button>
                  <button type="button" onClick={() => setGot({})} className="rounded-full px-2 py-0.5 font-medium text-slate-500 transition hover:bg-slate-100">Clear</button>
                </span>
              </div>
              <ul className="space-y-2">
                {items.map((i, idx) => {
                  const now = n(got[i.id]);
                  const before = Math.min(i.received, i.qty);
                  const adding = Math.min(now, Math.max(i.qty - before, 0));
                  const over = now > i.remaining;
                  const left = Math.max(i.remaining - now, 0);
                  return (
                    <li key={i.id} className="animate-rise rounded-2xl p-3 ring-1 ring-slate-200" style={{ animationDelay: `${idx * 40}ms` }}>
                      <input type="hidden" name="lineId" value={i.id} />
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{i.description}</p>
                          <p className="font-mono text-[11px] text-slate-400">{i.sku}</p>
                        </div>
                        <div className="flex items-center rounded-xl ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-blue-500/40">
                          <button type="button" onClick={() => set(i.id, now - 1)} disabled={now === 0} aria-label={`One less ${i.description}`} className="flex size-8 items-center justify-center text-slate-400 transition hover:text-slate-700 disabled:opacity-30">
                            <Minus className="size-3.5" />
                          </button>
                          <input
                            name="got"
                            inputMode="numeric"
                            value={got[i.id] ?? ""}
                            onChange={(e) => setGot((g) => ({ ...g, [i.id]: e.target.value.replace(/\D/g, "").slice(0, 7) }))}
                            placeholder="0"
                            aria-label={`Units of ${i.description} that arrived`}
                            className={cn("w-12 bg-transparent text-center text-sm font-semibold tabular-nums outline-none", over && "text-amber-700")}
                          />
                          <button type="button" onClick={() => set(i.id, now + 1)} aria-label={`One more ${i.description}`} className="flex size-8 items-center justify-center text-slate-400 transition hover:text-slate-700">
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <span className="w-12 text-xs text-slate-400 tabular-nums">of {i.remaining}</span>
                      </div>
                      {/* Already arrived (green) + this delivery (blue), out of what was ordered. */}
                      <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full bg-emerald-400" style={{ width: `${(before / i.qty) * 100}%` }} />
                        <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${(adding / i.qty) * 100}%` }} />
                      </div>
                      <p className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                        <span>{i.received ? `${i.received} of ${i.qty} already arrived` : `${i.qty} ordered`}</span>
                        <span className={cn(over ? "text-amber-700" : left ? "text-slate-500" : "text-emerald-700")}>
                          {over ? `${now - i.remaining} more than due` : left ? `${left} will still be due` : "Complete ✓"}
                        </span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>

            {state?.error && (
              <p role="alert" className="animate-rise flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" /> {state.error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t bg-slate-50/80 px-5 py-3.5">
            <div className="text-sm">
              <p className="font-medium tabular-nums">{units.toLocaleString("en-US")} {units === 1 ? "unit" : "units"} · {usd(value / 100)}</p>
              <p className="text-xs text-slate-500">
                {stillDue === 0 ? "This completes the order." : `${stillDue.toLocaleString("en-US")} units on ${itemsDue} ${itemsDue === 1 ? "item" : "items"} will still be due.`}
              </p>
            </div>
            <Button type="submit" disabled={pending || units === 0}>
              {pending ? <><LoaderCircle className="size-4 animate-spin" /> Saving…</> : <><PackageCheck className="size-4" /> Save delivery</>}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
