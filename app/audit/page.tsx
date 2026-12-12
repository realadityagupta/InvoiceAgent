import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight, Ban, Banknote, ChevronDown, CircleCheck, ClipboardList, PackageCheck, CircleX, ClipboardPaste, FileUp, FileText, Flag, Hand, Lock, MessageSquareText,
  Pause, Play, RotateCcw, ShieldX, Sparkles, TriangleExclamationPoint, type LucideIcon,
} from "lucide-react";
import { PageSkeleton } from "@/components/page-skeleton";
import { LocalTime } from "@/components/history/local-time";
import { LiveRefresh } from "@/components/history/live-refresh";
import { Robot, TypingDots, type Mood } from "@/components/robot";
import { CountUp } from "@/components/history/count-up";
import { ResetDemoButton } from "@/app/invoices/inbox-actions";
import { listAudit, listInvoices } from "@/lib/queries";
import { requireUser } from "@/lib/auth/user";
import { parseLabel } from "@/lib/stages";
import { PROBLEM, usd } from "@/lib/ui-text";
import { cn } from "@/lib/utils";

type Row = Awaited<ReturnType<typeof listAudit>>[number];
type Details = Record<string, unknown> | null;
type Discrepancy = { type: string; message: string };

// Each step of a check: icon, colour and a plain sentence.
/** A details value as text; anything that isn't a string or number becomes "" rather than "[object Object]". */
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
/** prefix + value when the value is present, else "". */
const opt = (prefix: string, v: unknown) => (str(v) ? prefix + str(v) : "");
const UPLOAD_TEXT: Record<string, string> = { "pdf-text": "A PDF bill was uploaded", "pdf-scan": "A scanned PDF bill was uploaded and read" };

const EVENT: Record<string, { Icon: LucideIcon; dot: string; text: (d: Details) => string }> = {
  run_started: { Icon: Play, dot: "bg-blue-500", text: () => "Check started" },
  extracted: { Icon: FileText, dot: "bg-sky-500", text: (d) => d?.containsInstructions ? "Read the bill (found hidden AI instructions and ignored them)" : "Read the bill" },
  flagged: { Icon: TriangleExclamationPoint, dot: "bg-red-500", text: () => "Found a problem and set the bill aside" },
  clarification_drafted: { Icon: MessageSquareText, dot: "bg-orange-500", text: () => "Wrote a message asking the supplier to fix it" },
  run_awaiting_approval: { Icon: Hand, dot: "bg-amber-500", text: () => "Everything matched. Asked a person to approve" },
  payment_approved: { Icon: CircleCheck, dot: "bg-emerald-500", text: (d) => `A person approved paying ${usd(Number(d?.amount ?? 0))}` },
  payment_rejected: { Icon: CircleX, dot: "bg-purple-500", text: (d) => {
    const reason = str(d?.reason);
    return reason ? `A person rejected the payment: “${reason}”` : "A person rejected the payment";
  } },
  run_completed: { Icon: Flag, dot: "bg-slate-700", text: () => "Check finished" },
  run_stopped: { Icon: Ban, dot: "bg-slate-400", text: () => "Someone stopped the check" },
  run_failed: { Icon: CircleX, dot: "bg-slate-400", text: () => "The check didn't finish" },
  run_step_limit: { Icon: CircleX, dot: "bg-slate-400", text: () => "The check ran out of steps" },
  invoice_pasted: { Icon: ClipboardPaste, dot: "bg-blue-500", text: () => "A new bill was pasted in" },
  invoice_uploaded: {
    Icon: FileUp,
    dot: "bg-blue-500",
    text: (d) => UPLOAD_TEXT[str(d?.source)] ?? "A photo of a bill was uploaded and read",
  },
  po_created: {
    Icon: ClipboardList,
    dot: "bg-indigo-500",
    text: (d) => {
      const total = typeof d?.totalCents === "number" ? ` (${usd(d.totalCents / 100)})` : "";
      return `Order ${str(d?.poNumber)} was created${opt(" for ", d?.vendor)}${total}`;
    },
  },
  payment_recorded: {
    Icon: Banknote,
    dot: "bg-emerald-600",
    text: (d) => {
      const amount = typeof d?.amountCents === "number" ? `: ${usd(d.amountCents / 100)}` : "";
      return `Payment recorded${amount}${opt(" by ", str(d?.method).toLowerCase())}${opt(" on ", d?.paidOn)}`;
    },
  },
  goods_received: {
    Icon: PackageCheck,
    dot: "bg-emerald-500",
    text: (d) => {
      const units = typeof d?.units === "number" ? `: ${d.units} units arrived` : "";
      return `Delivery ${str(d?.grnNumber)} recorded for order ${str(d?.poNumber)}${units}`;
    },
  },
  starter_added: { Icon: Sparkles, dot: "bg-blue-400", text: () => "Welcome! 3 demo bills were added for you to try" },
  demo_reset: { Icon: RotateCcw, dot: "bg-slate-400", text: () => "Demo reset: all bills are back to “Not checked yet”" },
};
const WHO: Record<string, string> = { agent: "BillBot", human: "You", system: "System" };

type CheckRows = { kind: "check"; invoiceId: number; rows: Row[] }; // oldest first
type Group = CheckRows | { kind: "single"; row: Row };

/** Rebuilds "check sessions": a run_started opens one, and that bill's events join it until its next start. */
function groupRows(rowsNewestFirst: Row[]): Group[] {
  const groups: Group[] = [];
  const open = new Map<number, CheckRows>();
  for (const r of [...rowsNewestFirst].reverse()) {
    if (r.invoiceId != null && r.action === "run_started") {
      const g: CheckRows = { kind: "check", invoiceId: r.invoiceId, rows: [r] };
      open.set(r.invoiceId, g);
      groups.push(g);
    } else if (r.invoiceId != null && open.has(r.invoiceId)) open.get(r.invoiceId)!.rows.push(r);
    else groups.push({ kind: "single", row: r });
  }
  return groups.reverse();
}

// ---- What a check came to, and what to do next ----
type Tone = "good" | "needs" | "bad" | "held" | "neutral" | "live";
type Verdict = {
  tone: Tone;
  label: string;
  headline: string;
  problems: Discrepancy[];
  warning: string | null;
  next: { text: string; cta: string | null };
};

const TONE: Record<Tone, { bar: string; chip: string; Icon: LucideIcon; next: string }> = {
  good: { bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700", Icon: CircleCheck, next: "bg-emerald-50 text-emerald-900" },
  needs: { bar: "bg-amber-400", chip: "bg-amber-50 text-amber-800", Icon: Hand, next: "bg-amber-50 text-amber-900" },
  bad: { bar: "bg-red-500", chip: "bg-red-50 text-red-700", Icon: TriangleExclamationPoint, next: "bg-red-50 text-red-900" },
  held: { bar: "bg-purple-400", chip: "bg-purple-50 text-purple-700", Icon: Pause, next: "bg-purple-50 text-purple-900" },
  neutral: { bar: "bg-slate-300", chip: "bg-slate-100 text-slate-600", Icon: CircleX, next: "bg-slate-50 text-slate-700" },
  live: { bar: "bg-blue-500 animate-pulse", chip: "bg-blue-50 text-blue-700", Icon: Play, next: "bg-blue-50 text-blue-900" },
};

const ENDINGS = new Set<string>(["run_completed", "run_awaiting_approval", "payment_approved", "payment_rejected", "run_stopped", "run_failed", "run_step_limit"]);

function verdictOf(rows: Row[]): Verdict {
  const d = (r: Row | undefined) => (r?.details ?? null) as Details;
  const problems = (d(rows.findLast((r) => r.action === "flagged"))?.discrepancies as Discrepancy[] | undefined) ?? [];
  const warning = d(rows.findLast((r) => r.action === "extracted"))?.containsInstructions ? "This bill tried to tell the AI to pay it. BillBot ignored that." : null;
  const end = rows.findLast((r) => ENDINGS.has(r.action));
  const base = { problems, warning };

  switch (end?.action) {
    case "payment_approved":
      return { ...base, tone: "good", label: "Approved", headline: `Everything matched. You approved paying ${usd(Number(d(end)?.amount ?? 0))}.`, next: { text: "Nothing to do. The payment is released.", cta: null } };
    case "payment_rejected": {
      const reason = str(d(end)?.reason);
      return { ...base, tone: "held", label: "On hold", headline: reason ? `You rejected the payment: “${reason}”` : "You rejected the payment.", next: { text: "Check it again if the supplier sends a new bill.", cta: "Open bill" } };
    }
    case "run_awaiting_approval":
      return { ...base, tone: "needs", label: "Needs your OK", headline: "Everything matched. BillBot is waiting for you to approve the payment.", next: { text: "Approve or reject the payment.", cta: "Decide now" } };
    case "run_stopped":
      return { ...base, tone: "neutral", label: "Stopped", headline: "The check was stopped before it finished. Nothing was paid.", next: { text: "Run the check again.", cta: "Check again" } };
    case "run_failed":
    case "run_step_limit":
      return { ...base, tone: "neutral", label: "Didn't finish", headline: "The check didn't finish. Nothing was paid.", next: { text: "Run it again. It usually works the second time.", cta: "Try again" } };
    case "run_completed": {
      if (str(d(end)?.decision) === "approved") {
        return { ...base, tone: "good", label: "Approved", headline: "Everything matched and the payment was approved.", next: { text: "Nothing to do.", cta: null } };
      }
      const asked = rows.some((r) => r.action === "clarification_drafted");
      const first = problems[0];
      return {
        ...base, tone: "bad", label: "Don't pay",
        headline: first ? `${PROBLEM[first.type] ?? "Problem found"}.` : "BillBot found a problem with this bill.",
        next: asked
          ? { text: "A message to the supplier is drafted. Send it and wait for a corrected bill.", cta: "See message" }
          : { text: "Review the bill and contact the supplier.", cta: "Open bill" },
      };
    }
  }
  // No ending yet: still going if recent, otherwise it died.
  if (Date.now() - rows.at(-1)!.createdAt.getTime() > 6 * 60_000) {
    return { ...base, tone: "neutral", label: "Didn't finish", headline: "The check stopped responding. Nothing was paid.", next: { text: "Run the check again.", cta: "Try again" } };
  }
  return { ...base, tone: "live", label: "Checking now", headline: "BillBot is checking this bill right now", next: { text: "It takes about 30 seconds.", cta: "Watch live" } };
}

function dayLabel(d: Date, now: Date) {
  const key = (x: Date) => x.toISOString().slice(0, 10);
  if (key(d) === key(now)) return "Today";
  if (key(d) === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}

// ---- Page ----
export default function HistoryPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Suspense fallback={<PageSkeleton />}>
        <History />
      </Suspense>
    </div>
  );
}

async function History() {
  await connection();
  const user = await requireUser("/audit");
  const [rows, invoices] = await Promise.all([listAudit(user.id), listInvoices(user.id)]);
  const labels = new Map(invoices.map((i) => [i.id, i.label]));
  const groups = groupRows(rows);
  const verdicts = new Map<CheckRows, Verdict>();
  for (const g of groups) if (g.kind === "check") verdicts.set(g, verdictOf(g.rows));
  const all = [...verdicts.values()];
  const busy = all.some((v) => v.tone === "live");

  const count = (t: Tone) => all.filter((v) => v.tone === t).length;
  const stats = [
    { label: "Checks", value: all.length, cls: "text-slate-900", dot: "bg-slate-400" },
    { label: "Problems caught", value: count("bad"), cls: "text-red-600", dot: "bg-red-500" },
    { label: "Need your OK", value: count("needs"), cls: "text-amber-600", dot: "bg-amber-400" },
    { label: "Approved", value: count("good"), cls: "text-emerald-600", dot: "bg-emerald-500" },
  ];

  const now = new Date();
  const days: { label: string; groups: Group[] }[] = [];
  for (const g of groups) {
    const label = dayLabel((g.kind === "check" ? g.rows.at(-1)! : g.row).createdAt, now);
    if (days.at(-1)?.label !== label) days.push({ label, groups: [] });
    days.at(-1)!.groups.push(g);
  }

  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">History</h1>
          <LiveRefresh busy={busy} />
          <p className="text-sm text-slate-600">Every check, what BillBot found, and what to do next.</p>
          <p className="flex items-center gap-1.5 text-xs text-slate-400"><Lock className="size-3" /> Entries can&apos;t be edited. Reset starts the demo over.</p>
        </div>
        <div className="shrink-0 pt-1"><ResetDemoButton /></div>
      </header>

      <Summary count={count} total={all.length} busy={busy} />

      <dl className="grid grid-cols-2 rounded-2xl border bg-white sm:grid-cols-4 sm:divide-x sm:divide-slate-200">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-4 transition hover:bg-slate-50">
            <dt className="flex items-center gap-1.5 text-xs text-slate-500"><span className={cn("size-1.5 rounded-full", s.dot)} />{s.label}</dt>
            <dd className={cn("mt-1 text-2xl font-bold tabular-nums", s.cls)}><CountUp value={s.value} /></dd>
          </div>
        ))}
      </dl>


      {days.map((day) => (
        <section key={day.label} className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{day.label}</h2>
          {day.groups.map((g, i) =>
            g.kind === "check"
              ? <CheckCard key={g.rows[0].id} group={g} verdict={verdicts.get(g)!} label={labels.get(g.invoiceId) ?? `Bill #${g.invoiceId}`} delay={i} />
              : <SingleEvent key={g.row.id} row={g.row} />,
          )}
        </section>
      ))}
      {rows.length >= 200 && <p className="text-center text-xs text-slate-400">Showing the latest 200 events.</p>}
    </>
  );
}

/** BillBot sums up the history in its own words, with the mood to match. */
function Summary({ count, total, busy }: Readonly<{ count: (t: Tone) => number; total: number; busy: boolean }>) {
  const bad = count("bad"), needs = count("needs"), good = count("good");
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  let mood: Mood, title: string, body: string, cta: { href: string; text: string } | null = null;
  if (busy) {
    mood = "thinking"; title = "I'm checking a bill right now…"; body = "Its card below will update by itself when I'm done.";
  } else if (total === 0) {
    mood = "sleepy"; title = "Nothing to report yet."; body = "Give me a bill and I'll write down everything I do here."; cta = { href: "/invoices", text: "Pick a bill" };
  } else if (needs > 0) {
    mood = "waiting"; title = `${n(needs, "bill is", "bills are")} waiting for your OK.`;
    const stopped = bad ? ` and stopped ${n(bad, "bad one", "bad ones")}` : "";
    body = `So far I've checked ${n(total, "bill", "bills")}${stopped}. Nothing gets paid until you say so.`;
  } else if (bad > 0) {
    mood = "worried"; title = `I stopped ${n(bad, "bill", "bills")} that shouldn't be paid.`;
    const fine = good ? `, ${good} went through fine` : "";
    body = `Out of ${n(total, "check", "checks")}${fine}. Each red card below says what's wrong and what to do.`;
  } else {
    mood = "happy"; title = good ? `All clear! ${n(good, "bill", "bills")} approved.` : "All checks are done.";
    body = "Nothing needs you right now.";
  }
  return (
    <Robot mood={mood} size="md" className="animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-slate-600">{body}</p>
        </div>
        {cta && (
          <Link href={cta.href} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-700">
            {cta.text} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </Robot>
  );
}

function CheckCard({ group, verdict: v, label, delay }: Readonly<{ group: CheckRows; verdict: Verdict; label: string; delay: number }>) {
  const { name, number } = parseLabel(label);
  const t = TONE[v.tone];
  const first = group.rows[0];
  const secs = Math.round((group.rows.at(-1)!.createdAt.getTime() - first.createdAt.getTime()) / 1000);
  const took = secs < 90 ? `${secs}s` : `${Math.round(secs / 60)} min`;
  const href = `/invoices/${group.invoiceId}`;

  return (
    <article className="group/card relative animate-rise overflow-hidden rounded-2xl border bg-white pl-1.5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg" style={{ animationDelay: `${Math.min(delay, 6) * 60}ms` }}>
      <span className={cn("absolute inset-y-0 left-0 w-1.5 transition-all duration-300 group-hover/card:w-2", t.bar)} aria-hidden />
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate">
            <Link href={href} className="font-semibold hover:underline">{name}</Link>
            <span className="ml-2 text-xs text-slate-400">
              {number ?? `#${group.invoiceId}`} · <LocalTime iso={first.createdAt.toISOString()} />
              {secs > 0 && ` · ${took}`}
            </span>
          </p>
          <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", t.chip)}>
            <t.Icon className={cn("size-3.5", v.tone === "live" && "animate-pulse")} /> {v.label}
          </span>
        </div>

        <div>
          <p className="text-[15px] font-medium leading-snug">
            {v.headline}{v.tone === "live" && <> <TypingDots className="text-blue-500" /></>}
          </p>
          {v.problems.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {v.problems.slice(0, 3).map((p) => (
                <li key={`${p.type}:${p.message}`} className="flex items-start gap-2 text-sm text-slate-600">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-red-400" />{p.message}
                </li>
              ))}
            </ul>
          )}
          {v.warning && <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-700"><ShieldX className="size-3.5" />{v.warning}</p>}
        </div>

        <div className={cn("flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm", t.next)}>
          <span><b className="font-semibold">Next:</b> {v.next.text}</span>
          {v.next.cta && (
            <Link href={href} className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline">
              {v.next.cta} <ArrowRight className="size-3.5 transition group-hover/card:translate-x-1" />
            </Link>
          )}
        </div>

        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs text-slate-500 hover:text-slate-800">
            <span className="flex -space-x-1">
              {group.rows.map((r) => (
                <span key={r.id} className={cn("size-2.5 rounded-full ring-2 ring-white", EVENT[r.action]?.dot ?? "bg-slate-300")} />
              ))}
            </span>
            See all {group.rows.length} steps
            <ChevronDown className="size-3.5 transition group-open:rotate-180" />
          </summary>
          <ol className="mt-3 space-y-2 border-l border-slate-200 pl-4">
            {group.rows.map((r) => {
              const e = EVENT[r.action];
              const Icon = e?.Icon ?? FileText;
              return (
                <li key={r.id} className="relative flex items-center gap-2 text-sm">
                  <span className={cn("absolute -left-6.25 flex size-4 items-center justify-center rounded-full text-white ring-2 ring-white", e?.dot ?? "bg-slate-400")}>
                    <Icon className="size-2.5" />
                  </span>
                  <span className="flex-1">{e ? e.text(r.details as Details) : r.action.replaceAll("_", " ")}</span>
                  <span className="shrink-0 text-xs text-slate-400">{WHO[r.actor] ?? r.actor} · <LocalTime iso={r.createdAt.toISOString()} /></span>
                </li>
              );
            })}
          </ol>
        </details>
      </div>
    </article>
  );
}

function SingleEvent({ row }: Readonly<{ row: Row }>) {
  const e = EVENT[row.action];
  const Icon = e?.Icon ?? FileText;
  return (
    <div className="flex animate-rise items-center gap-3 px-2 py-1 text-sm text-slate-500">
      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-white", e?.dot ?? "bg-slate-400")}><Icon className="size-3.5" /></span>
      <span className="flex-1">{e ? e.text(row.details as Details) : row.action.replaceAll("_", " ")}</span>
      <span className="text-xs text-slate-400"><LocalTime iso={row.createdAt.toISOString()} /></span>
    </div>
  );
}
