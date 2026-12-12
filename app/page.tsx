import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ArrowRight, ArrowUpRight, BadgeDollarSign, Calculator, CircleCheck, Copy, FileQuestionMark, Hand,
  PackageX, ScrollText, ShieldCheck, ShieldX, TriangleExclamationPoint, UserCheck, type LucideIcon,
} from "lucide-react";
import { listInvoices } from "@/lib/queries";
import { getUser } from "@/lib/auth/user";
import { STAGES, parseLabel } from "@/lib/stages";
import { STAGE_ICON } from "@/components/stage-icons";
import { StatusBadge } from "@/components/status-badge";
import { Robot } from "@/components/robot";
import { RobotHead } from "@/components/robot-head";
import { HeroDemo } from "@/components/home/hero-demo";
import { cn } from "@/lib/utils";
import { CountUp } from "@/components/history/count-up";

const PROBLEMS: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: BadgeDollarSign, title: "Charged too much", text: "The price on the bill is higher than the price you agreed." },
  { Icon: Copy, title: "Billed twice", text: "The same bill comes back, sometimes with a new number." },
  { Icon: PackageX, title: "Paying for missing items", text: "You're billed for 10 boxes, but only 8 arrived." },
];

const EXAMPLES = [
  "“Acme Steel, 3 items, total $5,810.20”",
  "“We ordered 10 beams at $420 each, and all 10 arrived”",
  "“Billed $441 per beam, agreed $420: that's 5% too much”",
  "“Don't pay. Ask Acme Steel to fix the price.”",
];

// Published figures, checked December 2026. Each one maps to a check BillBot runs on every bill.
const FACTS: { value: number; prefix?: string; suffix: string; label: string; fix: string; source: string; year: string; href: string }[] = [
  {
    value: 74, suffix: "%",
    label: "of organizations surveyed by the AFP were targeted by business email compromise in 2025: fake or altered bills and payment requests.",
    fix: "Unknown suppliers and bills that try to instruct the AI are stopped.",
    source: "AFP Payments Fraud and Control Survey", year: "2026",
    href: "https://www.financialprofessionals.org/about/learn-more/press-releases/Details/over-75-percent-of-us-firms-experienced-payments-fraud-in-2025-while-ai-adoption-for-fraud-mitigation-lags",
  },
  {
    value: 3, prefix: "$", suffix: " billion",
    label: "lost to business email compromise in 2025, from reports to the FBI alone. Up from $2.77 billion in 2024.",
    fix: "Nothing is paid without a matching order, a delivery and your click.",
    source: "FBI IC3 Internet Crime Report", year: "2025",
    // TODO: link the FBI's own IC3 2025 report once its URL is verified; this is ABA Banking Journal's coverage of it.
    href: "https://bankingjournal.aba.com/2026/04/fbi-cybercrime-losses-increased-26-in-2025/",
  },
  {
    value: 1.5, suffix: "%",
    label: "of all payments at a typical company are duplicates or mistakes. Across thousands of bills a year, that adds up.",
    fix: "Every bill is checked against earlier ones and its maths re-done.",
    source: "APQC Open Standards Benchmarking", year: "1,686 companies",
    href: "https://www.apqc.org/resource-library/resource-listing/percentage-duplicate-disbursements-processed",
  },
  {
    value: 18, suffix: " months",
    label: "is how long a typical billing scheme runs before anyone notices. Billing schemes are 22% of employee fraud cases.",
    fix: "Each bill is compared line by line, in about 30 seconds, not at audit time.",
    source: "ACFE Occupational Fraud: Report to the Nations", year: "2024",
    href: "https://www.asisonline.org/security-management-magazine/latest-news/today-in-security/2024/march/Analyzing-the-Occupational-Fraud-Problem/",
  },
];

const PROMISES: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: UserCheck, title: "Never pays by itself", text: "Every payment needs a person to click Approve." },
  { Icon: ScrollText, title: "Writes everything down", text: "Every step lands in History, which can't be edited." },
  { Icon: ShieldX, title: "Can't be tricked", text: "Bills that tell the AI to “just pay” are caught and ignored." },
];

// Which kind of problem each sample bill shows, from the hint in its name.
const CATEGORIES: { key: string; title: string; Icon: LucideIcon; color: string; test: (hint: string) => boolean }[] = [
  { key: "pass", title: "Should pass", Icon: CircleCheck, color: "bg-emerald-100 text-emerald-700", test: (h) => /clean|tolerance/.test(h) },
  { key: "price", title: "Wrong price", Icon: BadgeDollarSign, color: "bg-red-100 text-red-700", test: (h) => /demo|price/.test(h) },
  { key: "qty", title: "Wrong amount", Icon: PackageX, color: "bg-orange-100 text-orange-700", test: (h) => /short|qty|received/.test(h) },
  { key: "dup", title: "Billed twice", Icon: Copy, color: "bg-violet-100 text-violet-700", test: (h) => /resubmitted|same bill/.test(h) },
  { key: "paper", title: "Paperwork missing", Icon: FileQuestionMark, color: "bg-sky-100 text-sky-700", test: (h) => /vendor|PO/.test(h) },
  { key: "math", title: "Maths doesn't add up", Icon: Calculator, color: "bg-amber-100 text-amber-800", test: (h) => /total|tax/.test(h) },
  { key: "trick", title: "A trick bill", Icon: ShieldX, color: "bg-rose-100 text-rose-700", test: (h) => /injection/.test(h) },
];

export default function Home() {
  return (
    <div className="space-y-24 pb-8">
      <Hero />
      <WatchMe />
      <Problems />
      <Evidence />
      <Timeline />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100" />}>
        <Samples />
      </Suspense>
      <Promises />
      <FinalCta />
    </div>
  );
}

function SectionTitle({ kicker, title, text }: { kicker: string; title: string; text?: string }) {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">{kicker}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2>
      {text && <p className="mt-3 text-slate-600">{text}</p>}
    </div>
  );
}

function Hero() {
  return (
    <section className="py-10 lg:py-16">
      <div className="relative grid items-center gap-10 lg:grid-cols-[1.35fr_1fr]">
        <div className="order-2 space-y-6 lg:order-1">
          <p className="font-mono text-xs tracking-[0.25em] text-slate-500">MEET BILLBOT</p>
          <h1 className="text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl xl:text-[3.6rem]">
            <span className="block">I check your bills.</span>
            <span className="block bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 bg-clip-text pb-1 text-transparent">A little too carefully.</span>
            <span className="block">Want me to check one?</span>
          </h1>
          <p className="max-w-md text-lg text-slate-600">
            I compare every supplier bill with what you <b className="text-slate-900">ordered</b> and what actually <b className="text-slate-900">arrived</b>.
            Wrong? I tell you. Right? I ask before paying.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Suspense fallback={<CtaButton href="/invoices" />}>
              <DemoCta />
            </Suspense>
            <a href="#how" className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/70 px-5 py-3 font-medium transition hover:bg-white">
              How it works
            </a>
          </div>
          <p className="flex items-center gap-2 text-sm text-slate-500"><ShieldCheck className="size-4 text-emerald-600" /> Free demo · no real money · never pays without your click</p>
        </div>

        <div className="order-1 flex flex-col items-center lg:order-2">
          <div className="relative animate-float">
            <RobotHead mood="idle" track="full" size="min(52vw, 340px)" className="drop-shadow-[0_30px_30px_rgb(15_23_42/0.18)]" />
          </div>
          <span className="mt-2 h-4 w-48 rounded-[50%] bg-slate-900/10 blur-md" aria-hidden />
          <p className="mt-3 text-xs text-slate-400 pointer-coarse:hidden">Move your mouse: I&apos;m watching.</p>
        </div>
      </div>
    </section>
  );
}

function WatchMe() {
  return (
    <section className="grid items-center gap-12 lg:grid-cols-2">
      <div className="space-y-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Watch me work</p>
        <h2 className="text-3xl font-bold tracking-tight">Here&apos;s a check, sped up</h2>
        <p className="text-slate-600">
          I read the bill, find our order, compare every line, then decide. First an overcharged bill, then a correct one.
          A real check takes about 30 seconds.
        </p>
        <ul className="space-y-2 text-sm text-slate-700">
          <li className="flex items-center gap-2"><TriangleExclamationPoint className="size-4 text-red-500" /> Wrong bill: I stamp it <b>Don&apos;t pay</b> and say why</li>
          <li className="flex items-center gap-2"><Hand className="size-4 text-amber-500" /> Right bill: I ask you to approve</li>
        </ul>
      </div>
      <HeroDemo />
    </section>
  );
}

function CtaButton({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 font-medium text-white shadow-lg shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-slate-700">
      Check a bill <ArrowUpRight className="size-4" />
    </Link>
  );
}

async function DemoCta() {
  await connection();
  const user = await getUser();
  if (!user) return <CtaButton href="/auth/sign-up" />;
  const demo = (await listInvoices(user.id)).find((i) => i.label.includes("(demo)"));
  return <CtaButton href={demo ? `/invoices/${demo.id}` : "/invoices"} />;
}

function Problems() {
  return (
    <section>
      <SectionTitle kicker="The problem" title="Bills go wrong more often than you'd think" text="Paying them without checking means losing money. Checking them by hand is slow and boring." />
      <div className="grid gap-4 md:grid-cols-3">
        {PROBLEMS.map(({ Icon, title, text }, i) => (
          <div key={title} className="animate-rise rounded-2xl border bg-white p-6 shadow-sm" style={{ animationDelay: `${i * 120}ms` }}>
            <span className="flex size-12 items-center justify-center rounded-xl bg-red-50 text-red-600"><Icon className="size-6" /></span>
            <p className="mt-4 text-lg font-semibold">{title}</p>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Timeline() {
  return (
    <section id="how" className="scroll-mt-24">
      <SectionTitle kicker="How it works" title="4 steps, about 30 seconds" text="Here's what BillBot does with every bill, using the demo bill from Acme Steel as an example." />
      <ol className="relative mx-auto max-w-3xl">
        <span className="absolute bottom-6 left-6 top-6 w-0.5 bg-gradient-to-b from-blue-500 via-blue-300 to-emerald-400" aria-hidden />
        {STAGES.map((s, i) => {
          const Icon = STAGE_ICON[s.key];
          return (
            <li key={s.key} className="relative flex animate-rise gap-5 pb-8 last:pb-0" style={{ animationDelay: `${i * 150}ms` }}>
              <span className="relative z-10 flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md ring-4 ring-slate-50">
                <Icon className="size-6" />
              </span>
              <div className="flex-1 rounded-2xl border bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Step {i + 1}</p>
                <p className="text-lg font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-slate-600">{s.explain}</p>
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm italic text-slate-700">{EXAMPLES[i]}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Proof the problem is real: published numbers, each tied to the check that stops it. */
function Evidence() {
  return (
    <section>
      <SectionTitle
        kicker="Why this matters"
        title="This is happening right now"
        text="We looked it up. These numbers come from the FBI, finance professionals and fraud examiners, and they keep going up."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {FACTS.map((f, i) => (
          <article
            key={f.source}
            className="group flex animate-rise flex-col rounded-2xl border bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ animationDelay: `${i * 120}ms` }}
          >
            <p className="text-5xl font-bold tracking-tight tabular-nums text-slate-900">
              {f.prefix}
              {Number.isInteger(f.value) ? <CountUp value={f.value} ms={1200} /> : f.value}
              <span className="text-3xl text-blue-600">{f.suffix}</span>
            </p>
            <p className="mt-3 text-slate-600">{f.label}</p>
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <span><b className="font-semibold">BillBot:</b> {f.fix}</span>
            </p>
            <a
              href={f.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto inline-flex items-center gap-1 pt-4 text-xs text-slate-400 transition hover:text-slate-700"
            >
              {f.source} · {f.year} <ArrowUpRight className="size-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </article>
        ))}
      </div>
      <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-slate-500">
        All of these slip through when a bill is paid without comparing it to the order and the delivery. That comparison is exactly what BillBot does, on every bill.
      </p>
    </section>
  );
}

async function Samples() {
  await connection();
  const user = await getUser();
  const samples = user ? (await listInvoices(user.id)).filter((i) => i.isSample) : [];
  // Each bill goes in the first category its hint matches.
  const catOf = (label: string) => CATEGORIES.find((c) => c.test(parseLabel(label).hint ?? ""))?.key;
  const groups = CATEGORIES.map((c) => ({ ...c, bills: samples.filter((b) => catOf(b.label) === c.key) })).filter((g) => g.bills.length);
  const other = samples.filter((b) => !catOf(b.label));
  if (other.length) groups.push({ key: "other", title: "Other", Icon: FileQuestionMark, color: "bg-slate-100 text-slate-700", test: () => true, bills: other });

  return (
    <section id="try">
      <SectionTitle kicker="Try it yourself" title="Pick a sample bill and watch BillBot check it" text="Each sample hides a different problem (or none). Start with the green ones to see the approval step." />
      {groups.length === 0 ? (
        user ? (
          <p className="text-center text-sm text-slate-500">No sample bills in your account yet. Open <Link className="underline" href="/invoices">Bills</Link> and press Load sample data.</p>
        ) : (
          <p className="text-center text-sm text-slate-500">
            <Link className="font-medium underline" href="/auth/sign-up">Create a free account</Link> or{" "}
            <Link className="underline" href="/auth/sign-in">sign in</Link> to get your own copy of the sample bills.
          </p>
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(({ key, title, Icon, color, bills }) => (
            <div key={key} className="rounded-2xl border bg-white p-5 shadow-sm">
              <p className="mb-3 flex items-center gap-2 font-semibold">
                <span className={cn("flex size-8 items-center justify-center rounded-lg", color)}><Icon className="size-4" /></span>
                {title}
              </p>
              <ul className="space-y-1">
                {bills.map((b) => {
                  const { name, hint } = parseLabel(b.label);
                  return (
                    <li key={b.id}>
                      <Link href={`/invoices/${b.id}`} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition hover:bg-slate-50">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{name}</span>
                          {hint && <span className="block truncate text-xs text-slate-500">{hint}</span>}
                        </span>
                        <StatusBadge status={b.status} className="text-[11px]" />
                        <ArrowRight className="size-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Promises() {
  return (
    <section>
      <SectionTitle kicker="Safe by design" title="You're always in charge" />
      <div className="grid gap-4 md:grid-cols-3">
        {PROMISES.map(({ Icon, title, text }) => (
          <div key={title} className="flex gap-4 rounded-2xl border bg-white p-5 shadow-sm">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Icon className="size-5" /></span>
            <div>
              <p className="font-semibold">{title}</p>
              <p className="text-sm text-slate-600">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="overflow-hidden rounded-3xl bg-slate-900 p-8 text-white sm:p-12">
      <div className="flex flex-col items-start gap-8 md:flex-row md:items-center md:justify-between">
        <Robot mood="idle" size="lg" dark className="max-w-xl">
          <p className="text-xl font-semibold">Ready? Give me a bill to check.</p>
          <p className="text-sm text-slate-300">It takes about 30 seconds, and nothing gets paid without you.</p>
        </Robot>
        <Link href="/invoices" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-slate-900 transition hover:-translate-y-0.5">
          Open the bills <ArrowRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
