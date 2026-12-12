import { Check, ChevronDown, CircleCheck, CircleX, Hand, Info, Minus, TriangleExclamationPoint, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGES, type StageKey } from "@/lib/stages";
import { STAGE_ICON } from "@/components/stage-icons";
import { TypingDots } from "@/components/robot";
import type { CheckItem } from "./checklist";
import { stageStates, type Outcome, type StageState } from "./stage-state";

export type { Outcome };

// Soft tints, one accent per state. Colour only appears once a result is certain.
const NODE: Record<StageState, string> = {
  todo: "bg-white text-slate-300 ring-1 ring-slate-200",
  active: "bg-blue-600 text-white shadow-lg shadow-blue-600/25",
  ok: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200",
  bad: "bg-rose-50 text-rose-600 ring-1 ring-rose-200",
  wait: "bg-amber-50 text-amber-600 ring-1 ring-amber-200",
  skip: "border border-dashed border-slate-300 bg-white text-slate-300",
};
const WORD: Record<StageState, string> = { todo: "Up next", active: "Working", ok: "Passed", bad: "Problem", wait: "Needs you", skip: "Not needed" };
const DECIDE_WORD: Partial<Record<StageState, string>> = { ok: "Approved", bad: "Don't pay", wait: "Your call" };
const WORD_TONE: Record<StageState, string> = {
  todo: "text-slate-400", active: "text-blue-700", ok: "text-emerald-700", bad: "text-rose-600", wait: "text-amber-700", skip: "text-slate-400",
};

function NodeIcon({ k, state }: { k: StageKey; state: StageState }) {
  const Icon = STAGE_ICON[k];
  // Keyed by state so each change re-runs its little entrance animation.
  if (state === "ok") return <Check key="ok" className="draw-tick size-5" strokeWidth={3} />;
  if (state === "bad") return <X key="bad" className="animate-jolt size-5" strokeWidth={3} />;
  if (state === "wait") return <Hand key="wait" className="animate-wave size-5 origin-bottom" />;
  if (state === "skip") return <Minus key="skip" className="size-4" />;
  return <Icon key={state} className={cn("size-5", state === "active" && "animate-bob")} />;
}

/** One step: a round marker with a halo while working, its name and a one-word status. */
function Node({ k, title, state }: { k: StageKey; title: string; state: StageState }) {
  return (
    <div className="flex w-16 flex-col items-center text-center sm:w-24">
      <span className="relative flex size-11 items-center justify-center">
        {state === "active" && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-blue-400/30 [animation-duration:1.8s]" />}
        <span key={state} className={cn("relative flex size-11 animate-pop items-center justify-center rounded-full transition-colors duration-500", NODE[state])}>
          <NodeIcon k={k} state={state} />
        </span>
      </span>
      <span className="mt-2 text-xs leading-tight font-semibold text-slate-800 sm:text-sm">{title}</span>
      <span className={cn("text-[11px] sm:text-xs", WORD_TONE[state])}>
        {state === "active" ? <>Working <TypingDots /></> : (k === "decide" && DECIDE_WORD[state]) || WORD[state]}
      </span>
    </div>
  );
}

const LINE_ICON = {
  ok: { Icon: CircleCheck, cls: "text-emerald-500" },
  bad: { Icon: CircleX, cls: "text-rose-500" },
  warn: { Icon: TriangleExclamationPoint, cls: "text-amber-500" },
  wait: { Icon: Hand, cls: "text-amber-500" },
  info: { Icon: Info, cls: "text-slate-400" },
} as const;

/** One row per step that has news: its findings as small chips, the full sentences on click. */
function StepRow({ k, state, lines, delay }: { k: StageKey; state: StageState; lines: CheckItem[]; delay: number }) {
  const stage = STAGES.find((s) => s.key === k)!;
  const Icon = STAGE_ICON[k];
  const busy = lines.find((l) => l.icon === "busy");
  const done = lines.filter((l) => l.icon !== "busy");
  // A step with problems names them; a clean one stays quiet.
  const bad = done.filter((l) => l.icon === "bad");
  const shown = bad.length ? bad.slice(0, 2) : done.filter((l) => l.icon !== "info" || state !== "active");
  const more = bad.length > 2 ? bad.length - 2 : 0;

  return (
    <li className="animate-rise" style={{ animationDelay: `${delay * 60}ms` }}>
      <details className="group">
        <summary className={cn("flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 [&::-webkit-details-marker]:hidden", state === "bad" && "bg-rose-50/40")}>
          <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", state === "active" ? "bg-blue-50 text-blue-600" : "bg-slate-50 text-slate-400")}>
            <Icon className={cn("size-3.5", state === "active" && "animate-bob")} />
          </span>
          <span className="w-24 shrink-0 text-sm font-medium sm:w-28">{stage.title}</span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {state === "active" && <span className="text-sm text-blue-700">{busy?.text ?? `${stage.busy}…`} <TypingDots /></span>}
            {state !== "active" && shown.map((l) => <Chip key={l.key} item={l} />)}
            {more > 0 && <span className="text-xs text-rose-600">+{more} more</span>}
          </span>
          <ChevronDown className="size-4 shrink-0 text-slate-300 transition group-open:rotate-180" />
        </summary>
        <ul className="space-y-1.5 px-3 pt-1 pb-3 pl-[3.25rem]">
          {done.map((l) => {
            const { Icon: I, cls } = LINE_ICON[l.icon as keyof typeof LINE_ICON];
            return (
              <li key={l.key} className="flex items-start gap-2 text-sm text-slate-600">
                <I className={cn("mt-0.5 size-4 shrink-0", cls)} />
                <span>{l.text}</span>
              </li>
            );
          })}
          {busy && <li className="text-sm text-blue-700">{busy.text}</li>}
        </ul>
      </details>
    </li>
  );
}

function Chip({ item }: { item: CheckItem }) {
  const text = item.chip ?? item.text;
  const tone =
    item.icon === "bad" ? "bg-rose-50 text-rose-700 ring-rose-100"
    : item.icon === "warn" || item.icon === "wait" ? "bg-amber-50 text-amber-800 ring-amber-100"
    : "bg-white text-slate-600 ring-slate-200";
  const I = item.icon === "bad" ? X : item.icon === "warn" ? TriangleExclamationPoint : item.icon === "wait" ? Hand : item.icon === "ok" ? Check : Info;
  return (
    <span className={cn("inline-flex animate-pop items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1", tone)}>
      <I className={cn("size-3", item.icon === "ok" && "text-emerald-600")} strokeWidth={item.icon === "ok" || item.icon === "bad" ? 3 : 2} />
      {text}
    </span>
  );
}

/** The 4 steps as a calm progress line, then one short row per step saying what it found. */
export function Pipeline({ items, running, outcome }: { items: CheckItem[]; running: boolean; outcome: Outcome }) {
  const stages = stageStates(items, running, outcome);
  const started = running || items.length > 0 || outcome;
  const reached = stages.reduce((n, s, i) => (s.state !== "todo" ? i : n), 0);
  const settled = (s: StageState) => s === "ok" || s === "bad" || s === "wait" || s === "skip";

  return (
    <section className="rounded-3xl border bg-white p-5 shadow-[0_8px_30px_rgb(15_23_42/0.05)] sm:p-6">
      <div className="relative">
        {/* The line behind the markers: grey track, ink fill up to the last step reached, a dot travelling while working. */}
        <div aria-hidden className="absolute top-[22px] right-8 left-8 h-0.5 rounded-full bg-slate-100 sm:right-12 sm:left-12">
          <div className="h-full rounded-full bg-slate-800 transition-all duration-700 ease-out" style={{ width: `${(reached / (STAGES.length - 1)) * 100}%` }} />
          {running && (
            <span className="absolute top-1/2 size-2 -translate-y-1/2 rounded-full bg-blue-500 shadow-[0_0_0_4px_rgb(59_130_246/0.15)] transition-all duration-700" style={{ left: `calc(${(reached / (STAGES.length - 1)) * 100}% - 4px)` }} />
          )}
        </div>
        <ol className="relative flex justify-between" aria-label="Check progress">
          {STAGES.map((s, i) => (
            <li key={s.key} aria-label={`${s.title}: ${WORD[stages[i].state]}`} aria-current={stages[i].state === "active" ? "step" : undefined}>
              <Node k={s.key} title={s.title} state={stages[i].state} />
            </li>
          ))}
        </ol>
      </div>

      {started && (
        <ul className="mt-5 space-y-0.5 border-t pt-3">
          {STAGES.map((s, i) => {
            const { state, lines } = stages[i];
            if (state === "todo" || state === "skip" || (!lines.length && state !== "active")) return null;
            return <StepRow key={s.key} k={s.key} state={state} lines={lines} delay={i} />;
          })}
          {!running && stages.every((s) => settled(s.state)) && stages.some((s) => s.state === "skip") && (
            <li className="px-3 pt-1 text-xs text-slate-400">Steps marked “Not needed” were skipped because the answer was already clear.</li>
          )}
        </ul>
      )}
    </section>
  );
}
