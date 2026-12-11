import { Check, ChevronDown, CircleCheck, CircleX, Hand, Info, ShieldExclamationPoint, TriangleExclamationPoint, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGES, TOOL_STAGE, type StageKey } from "@/lib/stages";
import { STAGE_ICON } from "@/components/stage-icons";
import { TypingDots } from "@/components/robot";
import type { CheckItem } from "./checklist";

type StageState = "todo" | "active" | "ok" | "bad" | "wait";
export type Outcome = "ok" | "bad" | "wait" | null;

/** Works out each stage's state from the checklist lines, whether the agent is running, and the final outcome. */
function stageStates(items: CheckItem[], running: boolean, outcome: Outcome): { state: StageState; lines: CheckItem[] }[] {
  const byStage = STAGES.map((s) => items.filter((i) => TOOL_STAGE[i.tool ?? ""] === s.key));
  let lastTouched = -1;
  byStage.forEach((l, i) => { if (l.length) lastTouched = i; });

  return STAGES.map((s, i) => {
    const lines = byStage[i];
    let state: StageState = "todo";
    if (lines.some((l) => l.icon === "busy")) state = "active";
    else if (lines.some((l) => l.icon === "wait")) state = "wait";
    else if (lines.length) state = lines.some((l) => l.icon === "bad") ? "bad" : "ok";
    // Between tool calls the agent is "thinking": light up the next stage.
    if (state === "todo" && running && !items.some((l) => l.icon === "busy")) {
      const next = lastTouched === -1 ? 0 : lastTouched === 0 ? 1 : lastTouched === 2 ? 3 : lastTouched;
      if (i === next) state = "active";
    }
    if (s.key === "decide" && outcome && state !== "active") state = outcome;
    // A later stage finishing means earlier untouched stages were simply skipped.
    if (state === "todo" && (i < lastTouched || (outcome && !running))) state = "ok";
    return { state, lines };
  });
}

const NODE: Record<StageState, string> = {
  todo: "bg-slate-100 text-slate-400",
  active: "bg-blue-600 text-white animate-glow scale-110",
  ok: "bg-emerald-500 text-white animate-pop",
  bad: "bg-red-500 text-white animate-pop",
  wait: "bg-amber-500 text-white animate-pop",
};

const WORD: Record<StageState, string> = { todo: "Up next", active: "Working", ok: "Done", bad: "Problem!", wait: "Needs you" };
const DECIDE_WORD: Record<StageState, string> = { ...WORD, ok: "Pay it", bad: "Don't pay" };

function NodeIcon({ k, state }: { k: StageKey; state: StageState }) {
  const Icon = STAGE_ICON[k];
  if (state === "ok") return <Check className="size-7" strokeWidth={3} />;
  if (state === "bad") return <X className="size-7" strokeWidth={3} />;
  if (state === "wait") return <Hand className="size-7" />;
  return <Icon className={cn("size-7", state === "active" && "animate-bob")} />;
}

const ROW_TINT: Record<StageState, string> = { todo: "", active: "bg-blue-50/50", ok: "", bad: "bg-red-50/60", wait: "bg-amber-50/60" };
const ROW_ICON: Record<StageState, string> = {
  todo: "bg-slate-100 text-slate-400",
  active: "bg-blue-600 text-white",
  ok: "bg-slate-100 text-slate-500",
  bad: "bg-red-100 text-red-600",
  wait: "bg-amber-100 text-amber-700",
};

/** One line per step: icon, what came out of it as short chips, and the full sentences on click. */
function StepRow({ k, state, lines }: { k: StageKey; state: StageState; lines: CheckItem[] }) {
  const stage = STAGES.find((s) => s.key === k)!;
  const Icon = STAGE_ICON[k];
  const busy = lines.find((l) => l.icon === "busy");
  const done = lines.filter((l) => l.icon !== "busy");
  // A failed step names its problems; a clean one stays quiet.
  const bad = done.filter((l) => l.icon === "bad");
  const shown = bad.length ? bad.slice(0, 2) : done;
  const more = bad.length > 2 ? bad.length - 2 : 0;
  const End = state === "bad" ? CircleX : state === "wait" ? Hand : CircleCheck;

  return (
    <li className={cn("animate-rise first:rounded-t-xl last:rounded-b-xl", ROW_TINT[state])}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors", ROW_ICON[state])}>
            <Icon className={cn("size-4", state === "active" && "animate-bob")} />
          </span>
          <span className="w-28 shrink-0 text-sm font-semibold">{stage.title}</span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {state === "active" && (
              <span className="text-sm text-blue-800">{busy?.text ?? `${stage.busy}…`} <TypingDots /></span>
            )}
            {state !== "active" && shown.map((l) => <Chip key={l.key} item={l} />)}
            {more > 0 && <span className="text-xs text-red-700">+{more} more</span>}
          </span>
          {state !== "active" && <End className={cn("size-5 shrink-0", state === "bad" ? "text-red-600" : state === "wait" ? "text-amber-600" : "text-emerald-600")} />}
          <ChevronDown className="size-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
        </summary>
        <ul className="space-y-1.5 px-3 pb-3 pl-14">
          {done.map((l) => {
            const { Icon: I, cls } = LINE_ICON[l.icon as keyof typeof LINE_ICON];
            return (
              <li key={l.key} className="flex items-start gap-2 text-sm">
                <I className={cn("mt-0.5 size-4 shrink-0", cls)} />
                <span className={cn("text-slate-700", l.icon === "bad" && "text-red-800", l.icon === "warn" && "text-amber-900")}>{l.text}</span>
              </li>
            );
          })}
          {busy && <li className="text-sm text-blue-800">{busy.text}</li>}
        </ul>
      </details>
    </li>
  );
}

function Chip({ item }: { item: CheckItem }) {
  const text = item.chip ?? item.text;
  if (item.icon === "bad") return <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-sm font-medium text-red-800"><X className="size-3.5" strokeWidth={3} />{text}</span>;
  if (item.icon === "warn") return <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-900"><ShieldExclamationPoint className="size-3.5" />{text}</span>;
  if (item.icon === "wait") return <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"><Hand className="size-3.5" />{text}</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
      {item.icon === "ok" ? <Check className="size-3 text-emerald-600" strokeWidth={3} /> : <span className="size-1 rounded-full bg-slate-400" />}
      {text}
    </span>
  );
}

const LINE_ICON = {
  ok: { Icon: CircleCheck, cls: "text-emerald-600" },
  bad: { Icon: CircleX, cls: "text-red-600" },
  warn: { Icon: TriangleExclamationPoint, cls: "text-amber-600" },
  wait: { Icon: Hand, cls: "text-amber-600" },
  info: { Icon: Info, cls: "text-slate-500" },
} as const;

/** The 4-step picture: big icons joined by lines that fill up as the robot works, then one short row per step saying what it found. */
export function Pipeline({ items, running, outcome }: { items: CheckItem[]; running: boolean; outcome: Outcome }) {
  const stages = stageStates(items, running, outcome);
  const started = running || items.length > 0 || outcome;

  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <ol className="flex items-start">
        {STAGES.map((s, i) => {
          const { state } = stages[i];
          const last = i === STAGES.length - 1;
          const filled = state === "ok" || state === "bad" || state === "wait";
          const flowing = stages[i + 1]?.state === "active";
          return (
            <li key={s.key} className={cn("flex items-start", !last && "flex-1")}>
              <div className="flex w-20 flex-col items-center text-center sm:w-24">
                <span className={cn("flex size-14 items-center justify-center rounded-2xl transition-all duration-500", NODE[state])}>
                  <NodeIcon k={s.key} state={state} />
                </span>
                <span className="mt-2 text-sm font-semibold leading-tight">{s.title}</span>
                <span className={cn("text-xs", state === "active" ? "text-blue-700" : state === "bad" ? "text-red-600" : state === "wait" ? "text-amber-700" : "text-slate-400")}>
                  {state === "active" ? <>Working <TypingDots /></> : s.key === "decide" ? DECIDE_WORD[state] : WORD[state]}
                </span>
              </div>
              {!last && (
                <span className="relative mt-7 h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className={cn("absolute inset-y-0 left-0 rounded-full bg-emerald-400 transition-all duration-700", filled ? "w-full" : "w-0")} />
                  {flowing && <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 animate-travel rounded-full bg-blue-500 shadow" />}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {started && (
        <ul className="mt-5 divide-y rounded-xl border">
          {STAGES.map((s, i) => {
            const { state, lines } = stages[i];
            if (state === "todo" || (!lines.length && state !== "active")) return null;
            return <StepRow key={s.key} k={s.key} state={state} lines={lines} />;
          })}
        </ul>
      )}
    </section>
  );
}
