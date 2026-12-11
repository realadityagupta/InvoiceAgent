"use client";
import { useEffect, useState } from "react";
import { Check, Play, RotateCcw, Square, Timer, X } from "lucide-react";
import { Robot, TypingDots, type Mood } from "@/components/robot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { PROBLEM, usd } from "@/lib/ui-text";
import type { Decision } from "@/lib/agent/decision";

export type Phase =
  | { kind: "idle" }
  | { kind: "running"; current: string }
  | { kind: "running_elsewhere" }
  | { kind: "awaiting"; amount: number; canAct: boolean }
  | { kind: "decided"; decision: Decision; vendorMessage: string | null }
  | { kind: "stopped" }
  | { kind: "failed"; message: string }
  | { kind: "step_limit" };

const BOX = {
  gray: "border-slate-200 bg-white",
  blue: "border-blue-200 bg-blue-50/70",
  amber: "border-amber-300 bg-amber-50",
  green: "border-emerald-300 bg-emerald-50",
  red: "border-red-300 bg-red-50",
  purple: "border-purple-300 bg-purple-50",
};

const MOOD_FOR: Record<keyof typeof BOX, Mood> = { gray: "idle", blue: "thinking", amber: "waiting", green: "happy", red: "worried", purple: "waiting" };

/** The robot, saying the answer, inside a tinted card. */
function Box({ tone, title, mood, children }: { tone: keyof typeof BOX; title: React.ReactNode; mood?: Mood; children?: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl border-2 p-5 shadow-sm", BOX[tone])}>
      <Robot mood={mood ?? MOOD_FOR[tone]} size="lg">
        <div className="space-y-3">
          <p className="text-lg font-semibold leading-snug">{title}</p>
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
    <Box tone="blue" mood={slow ? "worried" : "thinking"} title={<>{current.replace(/…$/, "")} <TypingDots className="text-blue-600" /></>}>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-100">
          <div className="h-full rounded-full bg-blue-500 transition-all duration-1000" style={{ width: `${Math.min(95, (secs / 40) * 100)}%` }} />
        </div>
        <span className="flex items-center gap-1 text-xs tabular-nums text-blue-900/70"><Timer className="size-3.5" />{secs}s</span>
      </div>
      {slow ? (
        <p className="text-sm text-red-800">This is taking longer than usual. The AI service may be busy. You can wait, or stop and try again.</p>
      ) : (
        <p className="text-sm text-blue-900/70">Usually about 30 seconds. Watch the steps below light up. Nothing gets paid without you.</p>
      )}
      <div className="flex gap-2">
        <Button variant="outline" className="bg-white" onClick={onStop}><Square className="size-3.5" /> Stop</Button>
        {slow && <Button onClick={() => { onStop(); onRetry(); }}><RotateCcw className="size-4" /> Stop and try again</Button>}
      </div>
    </Box>
  );
}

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
        <Box tone="gray" title="Hi! Want me to check this bill?">
          <p className="text-sm text-slate-600">
            I&apos;ll read it, find what we ordered and what actually arrived, and compare them. Then I&apos;ll tell you if it&apos;s safe to pay.
            I never pay anything without your OK.
          </p>
          <Button size="lg" onClick={onStart} className="h-11 px-5 text-base"><Play className="size-4" /> Check this invoice</Button>
        </Box>
      );

    case "running":
      return <Running current={phase.current} onStop={onStop} onRetry={onRetry} />;

    case "running_elsewhere":
      return (
        <Box tone="blue" title={<>I&apos;m checking this bill right now <TypingDots className="text-blue-600" /></>}>
          <p className="text-sm text-blue-900/80">
            The check was started in another tab (or before you reloaded), so I can&apos;t show each step here.
            This page updates by itself when I&apos;m done, usually within a minute.
          </p>
          <Button variant="outline" className="bg-white" onClick={onRefresh}><RotateCcw className="size-4" /> Refresh now</Button>
        </Box>
      );

    case "awaiting":
      return (
        <Box tone="amber" mood="waiting" title={<>Everything matches! Can I pay <span className="text-emerald-700">{usd(phase.amount)}</span>?</>}>
          <p className="text-sm text-emerald-900/80">The supplier is known, the bill is not a duplicate, and prices and quantities match what was ordered and received.</p>
          {!phase.canAct ? (
            <p className="text-sm text-slate-600">Someone else started this check in another browser, so only they can approve it.</p>
          ) : rejecting ? (
            <div className="space-y-2">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you rejecting this payment?" rows={2} className="bg-white" />
              <div className="flex gap-2">
                <Button variant="destructive" disabled={reason.trim().length < 3} onClick={() => onDecide(false, reason.trim())}>Reject and put on hold</Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button size="lg" className="h-11 bg-emerald-600 px-5 text-base hover:bg-emerald-700" onClick={() => onDecide(true)}><Check className="size-5" /> Approve payment</Button>
              <Button size="lg" variant="outline" className="h-11 bg-white px-5 text-base" onClick={() => setRejecting(true)}><X className="size-5" /> Reject…</Button>
            </div>
          )}
        </Box>
      );

    case "decided": {
      const d = phase.decision;
      if (d.status === "approved") {
        return <Box tone="green" title="Approved! This bill will be paid."><p className="text-sm">{d.summary}</p></Box>;
      }
      if (d.status === "held") {
        return (
          <Box tone="purple" title="On hold: you rejected the payment.">
            <p className="text-sm">{d.summary}</p>
            <Button variant="outline" className="bg-white" onClick={onRetry}><RotateCcw className="size-4" /> Check again</Button>
          </Box>
        );
      }
      const first = d.discrepancies[0];
      return (
        <Box tone="red" title={<>Don&apos;t pay yet! {first ? PROBLEM[first.type] ?? "I found a problem" : "I found a problem"}.</>}>
          {d.discrepancies.length > 0 && (
            <ul className="space-y-1 text-sm text-red-900">
              {d.discrepancies.map((x, i) => <li key={i}>• {x.message}</li>)}
            </ul>
          )}
          {phase.vendorMessage && (
            <div className="rounded-md border bg-white p-3 text-sm">
              <p className="mb-1 text-xs font-medium text-slate-500">Message drafted to the supplier (not sent automatically):</p>
              <p className="italic text-slate-700">{phase.vendorMessage}</p>
            </div>
          )}
          <p className="text-sm text-slate-700"><b>Next step:</b> {d.recommendedAction}</p>
        </Box>
      );
    }

    case "stopped":
      return (
        <Box tone="gray" mood="sleepy" title="You stopped this check.">
          <p className="text-sm text-slate-600">Nothing was paid. You can start again whenever you like.</p>
          <Button onClick={onRetry}><RotateCcw className="size-4" /> Check again</Button>
        </Box>
      );

    case "step_limit":
      return (
        <Box tone="red" title="I ran out of steps before finishing.">
          <p className="text-sm">Nothing was paid. This is rare; trying again usually works.</p>
          <Button onClick={onRetry}><RotateCcw className="size-4" /> Try again</Button>
        </Box>
      );

    case "failed":
      return (
        <Box tone="red" title="Oops, I couldn't finish checking.">
          <p className="text-sm">{phase.message} Nothing was paid.</p>
          <Button onClick={onRetry}><RotateCcw className="size-4" /> Try again</Button>
        </Box>
      );
  }
}
