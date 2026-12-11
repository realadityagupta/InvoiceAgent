"use client";
import { useState } from "react";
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
  blue: "border-blue-200 bg-blue-50",
  amber: "border-amber-300 bg-amber-50",
  green: "border-emerald-300 bg-emerald-50",
  red: "border-red-300 bg-red-50",
  purple: "border-purple-300 bg-purple-50",
};

function Box({ tone, title, children }: { tone: keyof typeof BOX; title: string; children?: React.ReactNode }) {
  return (
    <div className={cn("space-y-3 rounded-xl border-2 p-5", BOX[tone])}>
      <p className="text-lg font-semibold leading-snug">{title}</p>
      {children}
    </div>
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
        <Box tone="gray" title="This invoice hasn't been checked yet.">
          <p className="text-sm text-slate-600">
            The agent will compare it with what we ordered and what actually arrived, then tell you whether it&apos;s safe to pay.
            Nothing is paid without your approval.
          </p>
          <Button size="lg" onClick={onStart}>Check this invoice</Button>
        </Box>
      );

    case "running":
      return (
        <Box tone="blue" title="Checking this invoice…">
          <div className="flex items-center gap-3 text-sm text-blue-900">
            <span className="inline-block size-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" />
            {phase.current}
          </div>
          <p className="text-xs text-blue-900/70">This usually takes about 30 seconds. You can stop at any time; nothing will be paid.</p>
          <Button variant="outline" onClick={onStop}>Stop</Button>
        </Box>
      );

    case "running_elsewhere":
      return (
        <Box tone="blue" title="This invoice is being checked right now.">
          <p className="text-sm text-blue-900/80">
            The check was started in another tab or before this page was reloaded, so its live progress isn&apos;t shown here.
            It usually finishes within a minute.
          </p>
          <Button variant="outline" onClick={onRefresh}>Refresh</Button>
        </Box>
      );

    case "awaiting":
      return (
        <Box tone="green" title={`✅ Everything matches. Approve payment of ${usd(phase.amount)}?`}>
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
              <Button size="lg" onClick={() => onDecide(true)}>Approve payment</Button>
              <Button size="lg" variant="outline" onClick={() => setRejecting(true)}>Reject…</Button>
            </div>
          )}
        </Box>
      );

    case "decided": {
      const d = phase.decision;
      if (d.status === "approved") {
        return <Box tone="green" title="✅ Approved. This invoice will be paid."><p className="text-sm">{d.summary}</p></Box>;
      }
      if (d.status === "held") {
        return (
          <Box tone="purple" title="⏸ On hold: the payment was rejected.">
            <p className="text-sm">{d.summary}</p>
            <Button variant="outline" onClick={onRetry}>Check again</Button>
          </Box>
        );
      }
      const first = d.discrepancies[0];
      return (
        <Box tone="red" title={`⚠️ Don't pay yet: ${first ? PROBLEM[first.type] ?? "a problem was found" : "a problem was found"}.`}>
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
        <Box tone="gray" title="You stopped this check.">
          <p className="text-sm text-slate-600">Nothing was paid. You can start again whenever you like.</p>
          <Button onClick={onRetry}>Check again</Button>
        </Box>
      );

    case "step_limit":
      return (
        <Box tone="red" title="The agent didn't finish in its 12-step limit.">
          <p className="text-sm">Nothing was paid. This is rare; trying again usually works.</p>
          <Button onClick={onRetry}>Try again</Button>
        </Box>
      );

    case "failed":
      return (
        <Box tone="red" title="Something went wrong while checking.">
          <p className="text-sm">{phase.message} Nothing was paid.</p>
          <Button onClick={onRetry}>Try again</Button>
        </Box>
      );
  }
}
