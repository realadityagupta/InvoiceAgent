"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from "ai";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { Timeline } from "./timeline";
import { ApprovalPanel } from "./approval-panel";
import { DecisionCard } from "./decision-card";
import { isToolPart, type ToolPart, type RunInfo } from "./types";

type Props = {
  invoiceId: number;
  initialRun: { id: string; messages: UIMessage[]; info: RunInfo; canAct: boolean } | null;
};

export function RunView({ invoiceId, initialRun }: Props) {
  const [session, setSession] = useState(
    initialRun ? { id: initialRun.id, messages: initialRun.messages, info: initialRun.info as RunInfo | null, canAct: initialRun.canAct, autoStart: false } : null,
  );
  const start = () => setSession({ id: crypto.randomUUID(), messages: [], info: null, canAct: true, autoStart: true });

  if (!session) {
    return (
      <div className="rounded-lg border border-dashed bg-white p-8 text-center">
        <p className="mb-4 text-sm text-slate-600">The agent hasn&apos;t run on this invoice yet.</p>
        <Button onClick={start}>Run agent</Button>
      </div>
    );
  }
  return <RunSession key={session.id} invoiceId={invoiceId} {...session} onRestart={start} />;
}

function RunSession({
  id, invoiceId, messages: initialMessages, info: initialInfo, canAct, autoStart, onRestart,
}: {
  id: string; invoiceId: number; messages: UIMessage[]; info: RunInfo | null; canAct: boolean; autoStart: boolean; onRestart: () => void;
}) {
  const router = useRouter();
  const [info, setInfo] = useState<RunInfo | null>(initialInfo);

  // After each stream ends, read the persisted outcome: the decision shown is the
  // server's guardrail-checked one, not whatever the model submitted.
  async function refreshInfo() {
    const res = await fetch(`/api/runs/${id}`);
    if (res.ok) setInfo(await res.json());
    router.refresh();
  }

  const { messages, sendMessage, status, error, stop, addToolApprovalResponse } = useChat({
    id,
    messages: initialMessages,
    transport: new DefaultChatTransport({
      api: "/api/runs",
      // The server owns the history: send only what's new (start → invoiceId, resume → the approval).
      prepareSendMessagesRequest: ({ messages, id }) => {
        const last = messages.at(-1)!;
        return { body: last.role === "user" ? { id, invoiceId } : { id, message: last } };
      },
    }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: () => void refreshInfo(),
    onError: () => void refreshInfo(),
  });

  const started = useRef(false);
  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true; // guards against React strict mode running the effect twice
      sendMessage({ text: `Run the agent on invoice #${invoiceId}` });
    }
  }, [autoStart, invoiceId, sendMessage]);

  const busy = status === "submitted" || status === "streaming";
  const toolParts = messages.flatMap((m) => m.parts).filter(isToolPart) as ToolPart[];
  const pending = toolParts.find((p) => p.type === "tool-approve_payment" && p.state === "approval-requested");
  const steps = toolParts.filter((p) => p.type !== "tool-submit_decision").length;

  const shownStatus = busy ? "running" : pending ? "awaiting_approval" : (info?.status ?? (error ? "failed" : "running"));
  const ended = !busy && !pending && ["stopped", "failed", "step_limit", "completed"].includes(shownStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <StatusBadge status={shownStatus} />
          <span className="text-slate-500">{steps} tool call{steps === 1 ? "" : "s"} · max 12 steps</span>
        </div>
        <div className="flex gap-2">
          {busy && <Button variant="outline" onClick={() => stop()}>Stop</Button>}
          {ended && <Button variant="outline" onClick={onRestart}>{shownStatus === "completed" ? "Run again" : "Retry"}</Button>}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {info?.error ?? "Something went wrong while the agent was running."} Press <b>Retry</b> to start a fresh run.
        </div>
      )}
      {!busy && info?.status === "stopped" && <div className="rounded-md border bg-white p-3 text-sm text-slate-700">You stopped this run. Nothing after the last completed step was done.</div>}
      {!busy && info?.status === "step_limit" && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">The agent hit the 12-step limit without finishing. Press Retry.</div>}
      {!busy && !error && info?.status === "failed" && info.error && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{info.error}</div>}

      {pending && (
        <ApprovalPanel
          amount={Number(pending.input?.amount ?? 0)}
          invoiceId={invoiceId}
          disabled={!canAct}
          onDecide={(approved, reason) => addToolApprovalResponse({ id: pending.approval!.id, approved, reason })}
        />
      )}

      {info?.decision && !busy && <DecisionCard decision={info.decision} />}

      <Timeline messages={messages} />

      {busy && (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <p className="text-xs text-slate-500">The agent is working… (free-tier models; a run takes about 30 seconds)</p>
        </div>
      )}
    </div>
  );
}
