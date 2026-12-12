"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Banknote, Calculator, Check, Clock, Copy, DollarSign, FileQuestionMark, FlaskConical, Hand, PackageX, Pause, RotateCcw, ShieldExclamationPoint, TriangleExclamationPoint, UserRoundSearch, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Robot, TypingDots, type Mood } from "@/components/robot";
import { STAGE_ICON } from "@/components/stage-icons";
import { CountUp } from "@/components/history/count-up";
import { STAGES, currentStageAfter, parseLabel } from "@/lib/stages";
import { usd } from "@/lib/ui-text";
import type { InboxItem } from "@/lib/queries";

// ---- What state a bill is in, in one place ----
type Kind = "new" | "checking" | "needs" | "problem" | "held" | "unfinished" | "approved" | "paid";
type Group = "waiting" | "checking" | "needs_you" | "done";

const kindOf = (status: string): Kind =>
  status === "new" ? "new"
  : status === "processing" ? "checking"
  : status === "awaiting_approval" ? "needs"
  : status === "flagged" || status === "clarification_requested" ? "problem"
  : status === "held" ? "held"
  : status === "approved" ? "approved"
  : status === "paid" ? "paid"
  : "unfinished";

const GROUP_OF: Record<Kind, Group> = { new: "waiting", checking: "checking", needs: "needs_you", problem: "needs_you", held: "needs_you", unfinished: "needs_you", approved: "done", paid: "done" };

const KIND: Record<Kind, { bar: string; text: string; label: string; cta: string }> = {
  new: { bar: "bg-slate-200", text: "text-slate-500", label: "Waiting", cta: "Check it" },
  checking: { bar: "bg-blue-500 animate-pulse", text: "text-blue-700", label: "Checking", cta: "Watch" },
  needs: { bar: "bg-amber-400", text: "text-amber-700", label: "Needs your OK", cta: "Decide" },
  problem: { bar: "bg-red-500", text: "text-red-700", label: "Don't pay", cta: "See why" },
  held: { bar: "bg-purple-400", text: "text-purple-700", label: "On hold", cta: "Open" },
  unfinished: { bar: "bg-slate-300", text: "text-slate-600", label: "Didn't finish", cta: "Try again" },
  approved: { bar: "bg-emerald-500", text: "text-emerald-700", label: "To pay", cta: "Mark as paid" },
  paid: { bar: "bg-emerald-600", text: "text-emerald-800", label: "Paid", cta: "See payment" },
};

const FILTERS: { key: Group | null; label: string; dot: string }[] = [
  { key: null, label: "All", dot: "bg-slate-900" },
  { key: "waiting", label: "Not checked", dot: "bg-slate-300" },
  { key: "checking", label: "Checking", dot: "bg-blue-500" },
  { key: "needs_you", label: "Needs you", dot: "bg-amber-400" },
  { key: "done", label: "Approved & paid", dot: "bg-emerald-500" },
];

const PROBLEM_ICON: Record<string, LucideIcon> = {
  price_variance: DollarSign, quantity_variance: PackageX, missing_goods_receipt: PackageX, duplicate_invoice: Copy,
  unknown_vendor: UserRoundSearch, missing_po: FileQuestionMark, total_mismatch: Calculator, tax_mismatch: Calculator,
};

function problemLine(p: NonNullable<InboxItem["problem"]>): string {
  return p.count > 1 ? `${p.text} (+${p.count - 1} more)` : p.text;
}

/** The short line under a card's status. */
function sentence(i: InboxItem, kind: Kind, quietSecs: number): React.ReactNode {
  switch (kind) {
    case "new": return "Not checked yet";
    case "checking": {
      const stage = STAGES[currentStageAfter(i.progress?.lastTool ?? null)];
      return quietSecs > 90 ? "Taking longer than usual…" : <>{stage.busy} <TypingDots className="text-blue-500" /></>;
    }
    case "needs": return "All matched. Approve?";
    case "problem": return i.problem ? problemLine(i.problem) : "I found a problem";
    case "held": return "You rejected it. It's on hold.";
    case "unfinished": return "Didn't finish. Try again";
    case "approved": return i.totalCents != null ? `Approved · ready to pay ${usd(i.totalCents / 100)}` : "Approved · ready to pay";
    case "paid": return i.totalCents != null ? `Paid ${usd(i.totalCents / 100)}` : "Paid";
  }
}

/** The single round icon that tells a card's state. */
function StatusOrb({ item, kind, trick }: { item: InboxItem; kind: Kind; trick: boolean }) {
  let Icon: LucideIcon, cls: string, iconCls = "", label: string;
  if (kind === "checking") {
    const stage = STAGES[currentStageAfter(item.progress?.lastTool ?? null)];
    Icon = STAGE_ICON[stage.key]; cls = "bg-blue-50 text-blue-600"; iconCls = "animate-bob"; label = stage.busy;
  } else if (kind === "problem") {
    Icon = trick ? ShieldExclamationPoint : (item.problem && PROBLEM_ICON[item.problem.type]) || TriangleExclamationPoint;
    cls = "bg-red-100 text-red-600"; iconCls = "animate-jolt"; label = "Problem found";
  } else {
    ({ Icon, cls, iconCls, label } = {
      new: { Icon: Clock, cls: "bg-slate-100 text-slate-400", iconCls: "", label: "Not checked" },
      needs: { Icon: Hand, cls: "bg-amber-100 text-amber-600", iconCls: "animate-wave origin-bottom", label: "Needs your OK" },
      held: { Icon: Pause, cls: "bg-purple-100 text-purple-600", iconCls: "", label: "On hold" },
      unfinished: { Icon: RotateCcw, cls: "bg-slate-100 text-slate-500", iconCls: "", label: "Didn't finish" },
      approved: { Icon: Check, cls: "bg-emerald-500 text-white", iconCls: "draw-tick", label: "Approved" },
      paid: { Icon: Banknote, cls: "bg-emerald-600 text-white", iconCls: "", label: "Paid" },
    }[kind]);
  }
  // Keyed on the icon so a state change remounts it and it pops in fresh.
  return (
    <span key={`${kind}-${label}`} className={cn("relative flex size-11 shrink-0 animate-pop items-center justify-center rounded-full", cls)} role="img" aria-label={label}>
      {kind === "checking" && <span aria-hidden className="absolute -inset-1 animate-spin rounded-full border-2 border-blue-200 border-t-blue-500" />}
      <Icon className={cn("size-5", iconCls)} strokeWidth={kind === "approved" ? 3 : 2} />
    </span>
  );
}

function useSecondsSince(iso: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  return iso ? Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000)) : 0;
}

// Brand tones only: ink, lavender and sky.
const AVATAR = ["bg-slate-900", "bg-blue-500", "bg-sky-600", "bg-blue-700", "bg-slate-600", "bg-sky-500"];
const avatarColor = (name: string) => AVATAR[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length];

// ---- Board ----
export function InboxBoard({ initial }: { initial: InboxItem[] }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<Group | null>(null);
  // New server data (e.g. after Reset demo) replaces what the poller last saw.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) { setSeen(initial); setItems(initial); }

  const anyBusy = items.some((i) => i.status === "processing");
  // Poll fast while something is being checked, slowly otherwise (others share this demo).
  useEffect(() => {
    const t = setInterval(async () => {
      const res = await fetch("/api/invoices", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setItems(await res.json());
    }, anyBusy ? 2000 : 15000);
    return () => clearInterval(t);
  }, [anyBusy]);

  const groupOf = (i: InboxItem) => GROUP_OF[kindOf(i.status)];
  const count = (g: Group | null) => (g ? items.filter((i) => groupOf(i) === g).length : items.length);
  const shown = filter ? items.filter((i) => groupOf(i) === filter) : items;

  return (
    <div className="space-y-6">
      <Helper items={items} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border bg-white p-1" role="tablist" aria-label="Filter bills">
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <button
                key={f.label}
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(f.key)}
                className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition", on ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")}
              >
                {f.key && <span className={cn("size-1.5 rounded-full", f.dot, f.key === "checking" && count("checking") > 0 && "animate-pulse")} />}
                {f.label}
                <span className={cn("text-xs tabular-nums", on ? "text-white/70" : "text-slate-400")}><CountUp value={count(f.key)} /></span>
              </button>
            );
          })}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">
          {items.length === 0 ? <>No bills yet. Press <b>Reset demo</b> to load the samples, or paste one.</> : "Nothing here right now."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i, n) => <InvoiceCard key={i.id} item={i} delay={n} />)}
        </div>
      )}
    </div>
  );
}

/** The robot says the single most useful thing to do next. */
function Helper({ items }: { items: InboxItem[] }) {
  const busy = items.find((i) => i.status === "processing");
  const approve = items.filter((i) => i.status === "awaiting_approval");
  const problems = items.filter((i) => kindOf(i.status) === "problem");
  const fresh = items.filter((i) => kindOf(i.status) === "new");

  let mood: Mood, title: React.ReactNode, body: string, cta: { href: string; text: string } | null = null;
  if (busy) {
    mood = "thinking";
    title = <>I&apos;m checking <b>{parseLabel(busy.label).name}</b> right now <TypingDots className="text-blue-500" /></>;
    body = "Watch its card below, or open it to see each step.";
    cta = { href: `/invoices/${busy.id}`, text: "Watch live" };
  } else if (approve.length) {
    mood = "waiting";
    title = `${approve.length === 1 ? "1 bill looks" : `${approve.length} bills look`} right. I need your OK to pay.`;
    body = "I never pay anything by myself.";
    cta = { href: `/invoices/${approve[0].id}`, text: "Review" };
  } else if (problems.length) {
    mood = "worried";
    title = `I stopped ${problems.length === 1 ? "1 bill" : `${problems.length} bills`} from being paid.`;
    body = `Each red card says what's wrong.${fresh.length ? ` ${fresh.length} more still to check.` : ""}`;
    cta = fresh.length ? { href: `/invoices/${fresh[0].id}`, text: "Check the next one" } : null;
  } else if (fresh.length) {
    mood = "idle";
    title = "Hi! Pick a bill and I'll check it.";
    body = "I compare it with what we ordered and what arrived. About 30 seconds each.";
    cta = { href: `/invoices/${fresh[0].id}`, text: "Check the first one" };
  } else {
    mood = items.length ? "happy" : "sleepy";
    title = items.length ? "All done! Every bill has been checked." : "Nothing to check yet.";
    body = items.length ? "Press Reset demo to start over." : "Press Reset demo to load sample bills.";
  }

  return (
    <Robot mood={mood} size="md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{title}</p>
          <p className="text-sm text-slate-600">{body}</p>
        </div>
        {cta && (
          <Link href={cta.href} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-700">
            {cta.text} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </Robot>
  );
}

function InvoiceCard({ item, delay }: { item: InboxItem; delay: number }) {
  const { name, number, hint } = parseLabel(item.label);
  const kind = kindOf(item.status);
  const k = KIND[kind];
  const quiet = useSecondsSince(kind === "checking" ? item.progress?.lastActivity : undefined);

  return (
    <Link
      href={`/invoices/${item.id}`}
      className={cn(
        "group relative flex animate-rise flex-col gap-3 overflow-hidden rounded-2xl border bg-white p-4 pl-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg",
        kind === "checking" && "border-blue-200",
      )}
      style={{ animationDelay: `${Math.min(delay, 9) * 40}ms` }}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1.5 transition-all duration-300 group-hover:w-2", k.bar)} aria-hidden />
      {kind === "checking" && (
        <span aria-hidden className="pointer-events-none absolute inset-0 animate-shimmer bg-[linear-gradient(110deg,transparent_30%,rgb(149_140_232/0.08)_50%,transparent_70%)] bg-[length:200%_100%]" />
      )}

      <div className="flex items-center gap-3">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg font-bold text-white", avatarColor(name))}>{name.charAt(0)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{name}</p>
          <p className="text-xs text-slate-400">{number ?? `Bill #${item.id}`}</p>
        </div>
        <p className={cn("text-right text-base font-bold tabular-nums", item.totalCents == null && "text-slate-300")} title={item.totalCents == null ? "Found when the bill is read" : undefined}>
          {item.totalCents != null ? usd(item.totalCents / 100) : "—"}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <StatusOrb item={item} kind={kind} trick={!!hint && /injection/i.test(hint)} />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-semibold", k.text)}>{k.label}</p>
          <p className={cn("truncate text-sm", kind === "new" ? "text-slate-400" : "text-slate-600")} title={item.problem?.message}>{sentence(item, kind, quiet)}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        {hint ? (
          <span className="text-slate-300 transition hover:text-slate-500" title={`Test: ${hint}`} aria-label={`What this sample bill tests: ${hint}`}>
            <FlaskConical className="size-3.5" />
          </span>
        ) : <span />}
        <span className="inline-flex shrink-0 -translate-x-2 items-center gap-1 text-sm font-medium text-slate-700 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
          {k.cta} <ArrowRight className="size-4" />
        </span>
      </div>
    </Link>
  );
}
