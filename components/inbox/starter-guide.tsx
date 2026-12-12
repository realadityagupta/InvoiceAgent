import Link from "next/link";
import { ArrowRight, Check, CircleCheck, PackageX, Sparkles, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { match: "should pass", Icon: CircleCheck, tone: "text-emerald-600 bg-emerald-50", title: "A bill that's all good", text: "Watch it pass, then approve and mark it paid." },
  { match: "price too high", Icon: TrendingUp, tone: "text-rose-600 bg-rose-50", title: "A price that's too high", text: "See BillBot catch it and draft a note to the supplier." },
  { match: "short delivery", Icon: PackageX, tone: "text-amber-600 bg-amber-50", title: "Fewer items arrived", text: "See it compare what arrived with what was billed." },
];

/** Shown on Bills while the starter demos are still waiting: three clear things to try. */
export function StarterGuide({ bills }: { bills: { id: number; label: string; status: string }[] }) {
  const steps = STEPS.map((s) => ({ ...s, bill: bills.find((b) => b.label.includes(`demo · ${s.match}`)) })).filter((s) => s.bill);
  if (!steps.length || steps.every((s) => s.bill!.status !== "new")) return null;
  return (
    <section className="animate-rise rounded-3xl border bg-gradient-to-br from-blue-50/70 via-white to-white p-5 sm:p-6">
      <p className="flex items-center gap-1.5 text-xs font-medium text-blue-700"><Sparkles className="size-3.5" /> Start here</p>
      <h2 className="mt-1 font-semibold">Try BillBot on these {steps.length} demo bills</h2>
      <p className="text-sm text-slate-600">Open one and press <b className="font-medium">Check this bill</b>. Each shows a different result, in about 30 seconds.</p>
      <ol className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {steps.map(({ Icon, tone, title, text, bill }, i) => {
          const done = bill!.status !== "new";
          return (
            <li key={bill!.id} className="animate-rise" style={{ animationDelay: `${i * 80}ms` }}>
              <Link href={`/invoices/${bill!.id}`} className="group flex h-full flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-slate-300">
                <span className="flex items-center justify-between">
                  <span className={cn("flex size-8 items-center justify-center rounded-xl", tone)}><Icon className="size-4" /></span>
                  {done
                    ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="size-3.5" /> Tried</span>
                    : <span className="text-xs text-slate-400">{i + 1} of {steps.length}</span>}
                </span>
                <span className="font-medium">{title}</span>
                <span className="flex-1 text-xs text-slate-500">{text}</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                  {done ? "See result" : "Open and check"} <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
