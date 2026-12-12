"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight, Check, CircleAlert, CircleCheck, Clock3, CloudOff, FileSearch, Hand, LoaderCircle, PauseCircle, Play, RotateCcw,
  Scale, ShieldCheck, Square, Timer, X,
} from "lucide-react";
import { Robot, TypingDots, type Mood } from "@/components/robot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { PROBLEM, usd } from "@/lib/ui-text";
import { friendlyError } from "@/lib/friendly-error";
import type { Decision } from "@/lib/agent/decision";

export type Phase =
  | { kind: "idle" }
  | { kind: "running"; current: string }
  | { kind: "running_elsewhere" }
  | { kind: "awaiting"; amount: number; canAct: boolean }
  | { kind: "decided"; decision: Decision; vendorMessage: string | null; paid?: boolean }
  | { kind: "stopped" }
  | { kind: "failed"; message: string }
  | { kind: "step_limit" };

type Tone = "slate" | "blue" | "amber" | "green" | "rose" | "violet";

const TONE: Record<Tone, { card: string; chip: string; mood: Mood }> = {
  slate: { card: "border-slate-200", chip: "bg-slate-100 text-slate-600", mood: "idle" },
  blue: { card: "border-blue-200", chip: "bg-blue-50 text-blue-700", mood: "thinking" },
  amber: { card: "border-amber-200", chip: "bg-amber-50 text-amber-700", mood: "waiting" },
  green: { card: "border-emerald-200", chip: "bg-emerald-50 text-emerald-700", mood: "happy" },
  rose: { card: "border-rose-200", chip: "bg-rose-50 text-rose-700", mood: "worried" },
  violet: { card: "border-violet-200", chip: "bg-violet-50 text-violet-700", mood: "waiting" },
};

/** The robot with a status label, one short title and the next action, inside a calm white card. */
function Box({ tone, label, LabelIcon, spin, title, mood, children }: {
  tone: Tone; label: string; LabelIcon: React.ElementType; spin?: boolean; title: React.ReactNode; mood?: Mood; children?: React.ReactNode;
}) {
  const t = TONE[tone];
  return (
    <div className={cn("animate-rise rounded-3xl border bg-white p-5 shadow-[0_8px_30px_rgb(15_23_42/0.05)] sm:p-6", t.card)}>
      <Robot mood={mood ?? t.mood} size="md">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", t.chip)}>
              <LabelIcon className={cn("size-3.5", spin && "animate-spin")} /> {label}
            </span>
            <p className="text-lg leading-snug font-semibold">{title}</p>
          </div>
          {children}
        </div>
      </Robot>
    </div>
  );
}

function useElapsed() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return secs;
}

function Running({ current, onStop, onRetry }: { current: string; onStop: () => void; onRetry: () => void }) {
  const secs = useElapsed();
  const slow = secs >= 60;
  return (
    <Box tone="blue" label="Checking" LabelIcon={LoaderCircle} spin mood={slow ? "worried" : "thinking"} title={<>{current.replace(/…$/, "")} <TypingDots className="text-blue-600" /></>}>
      <div className="flex items-center gap-3">
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-blue-100">
          <div className="h-full rounded-full bg-blue-500 transition-all duration-1000" style={{ width: `${Math.min(95, (secs / 40) * 100)}%` }} />
        </div>
        <span className="flex items-center gap-1 text-xs text-slate-500 tabular-nums"><Timer className="size-3.5" />{secs}s <span className="text-slate-400">/ ~30s</span></span>
      </div>
      {slow && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <Clock3 className="mt-0.5 size-4 shrink-0" /> Taking longer than usual. The free AI service may be busy.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onStop}><Square className="size-3" /> Stop</Button>
        {slow && <Button size="sm" onClick={() => { onStop(); onRetry(); }}><RotateCcw className="size-3.5" /> Stop and try again</Button>}
        {!slow && <span className="text-xs text-slate-400">Nothing gets paid without you.</span>}
      </div>
    </Box>
  );
}

const PREVIEW = [
  { Icon: FileSearch, text: "Read the bill" },
  { Icon: Scale, text: "Compare it with your order and delivery" },
  { Icon: ShieldCheck, text: "Ask you before paying" },
];

const PASSED = ["Known supplier", "Not a duplicate", "Prices match the order", "Everything arrived"];

/** The one thing a person needs to know about this invoice, in plain English, plus the next action. */
export function AnswerBanner({
  phase, onStart, onStop, onRetry, onDecide, onRefresh,
}: {
  phase: Phase;
  onRefresh: () => void;
  onStart: () => void;
  onStop: () => void;
  onRetry: () => void;
  onDecide: (approved: boolean, reason?: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  switch (phase.kind) {
    case "idle":
      return (
        <Box tone="slate" label="Not checked yet" LabelIcon={Clock3} title="Ready to check this bill">
          <ol className="grid gap-2 sm:grid-cols-3">
            {PREVIEW.map(({ Icon, text }, i) => (
              <li key={text} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
                  <Icon className="size-3.5" />
                </span>
                <span><span className="text-slate-400">{i + 1}.</span> {text}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={onStart} className="h-10 px-4"><Play className="size-4" /> Check this bill</Button>
            <span className="text-xs text-slate-500">About 30 seconds · nothing is paid without your OK</span>
          </div>
        </Box>
      );

    case "running":
      return <Running current={phase.current} onStop={onStop} onRetry={onRetry} />;

    case "running_elsewhere":
      return (
        <Box tone="blue" label="Checking" LabelIcon={LoaderCircle} spin title={<>Checking in another tab <TypingDots className="text-blue-600" /></>}>
          <p className="text-sm text-slate-600">This page updates by itself when the check is done, usually within a minute.</p>
          <Button variant="outline" size="sm" onClick={onRefresh}><RotateCcw className="size-3.5" /> Refresh now</Button>
        </Box>
      );

    case "awaiting":
      return (
        <Box tone="amber" label="Needs your approval" LabelIcon={Hand} mood="waiting" title={<>Everything matches. Pay <span className="text-emerald-700">{usd(phase.amount)}</span>?</>}>
          <ul className="flex flex-wrap gap-1.5">
            {PASSED.map((p) => (
              <li key={p} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <Check className="size-3" /> {p}
              </li>
            ))}
          </ul>
          {!phase.canAct ? (
            <p className="text-sm text-slate-600">This check was started in another browser, so only that person can approve it.</p>
          ) : rejecting ? (
            <div className="space-y-2">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you holding this payment? (e.g. waiting for a credit note)" rows={2} />
              <div className="flex gap-2">
                <Button variant="outline" disabled={reason.trim().length < 3} onClick={() => onDecide(false, reason.trim())}><PauseCircle className="size-4" /> Put on hold</Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="lg" className="h-10 bg-emerald-600 px-4 hover:bg-emerald-700" onClick={() => onDecide(true)}><Check className="size-4" /> Approve payment</Button>
              <Button size="lg" variant="outline" className="h-10 px-4" onClick={() => setRejecting(true)}><X className="size-4" /> Don&apos;t pay yet…</Button>
            </div>
          )}
        </Box>
      );

    case "decided": {
      const d = phase.decision;
      if (d.status === "approved" && phase.paid) {
        return (
          <Box tone="green" label="Paid" LabelIcon={CircleCheck} title="Checked, approved and paid">
            <p className="text-sm text-slate-600">{d.summary}</p>
          </Box>
        );
      }
      if (d.status === "approved") {
        return (
          <Box tone="green" label="Approved" LabelIcon={CircleCheck} title="Approved for payment">
            <p className="text-sm text-slate-600">{d.summary}</p>
          </Box>
        );
      }
      if (d.status === "held") {
        return (
          <Box tone="violet" label="On hold" LabelIcon={PauseCircle} title="Payment is on hold">
            <p className="text-sm text-slate-600">{d.summary}</p>
            <Button variant="outline" size="sm" onClick={onRetry}><RotateCcw className="size-3.5" /> Check again</Button>
          </Box>
        );
      }
      const first = d.discrepancies[0];
      return (
        <Box tone="rose" label="Don't pay yet" LabelIcon={CircleAlert} title={first ? PROBLEM[first.type] ?? "I found a problem" : "I found a problem"}>
          {d.discrepancies.length > 0 && (
            <ul className="divide-y divide-rose-100 overflow-hidden rounded-xl ring-1 ring-rose-100">
              {d.discrepancies.map((x, i) => (
                <li key={i} className="flex items-start gap-2 bg-rose-50/40 px-3 py-2 text-sm text-slate-700">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-rose-500" /> {x.message}
                </li>
              ))}
            </ul>
          )}
          <p className="flex items-start gap-2 text-sm text-slate-700">
            <ArrowRight className="mt-0.5 size-4 shrink-0 text-slate-400" /> <span><b className="font-medium">Next:</b> {d.recommendedAction}</span>
          </p>
        </Box>
      );
    }

    case "stopped":
      return (
        <Box tone="slate" label="Stopped" LabelIcon={Square} mood="sleepy" title="You stopped this check">
          <p className="text-sm text-slate-600">Nothing was paid. Start again whenever you like.</p>
          <Button size="sm" onClick={onRetry}><RotateCcw className="size-3.5" /> Check again</Button>
        </Box>
      );

    case "step_limit":
    case "failed": {
      const f = friendlyError(phase.kind === "failed" ? phase.message : "without submitting a decision");
      return (
        <Box tone="amber" label="Didn't finish" LabelIcon={CloudOff} mood="worried" title={f.title}>
          <p className="text-sm text-slate-600">{f.message} Nothing was paid.</p>
          {f.retry && <Button size="sm" onClick={onRetry}><RotateCcw className="size-3.5" /> Try again</Button>}
        </Box>
      );
    }
  }
}
