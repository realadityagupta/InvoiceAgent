"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from "ai";
import { AnswerBanner, type Phase } from "./answer-banner";
import { Checklist, checklistItems } from "./checklist";
import { ComparisonTable } from "./comparison-table";
import { Timeline } from "./timeline";
import { isToolPart, toolError, type ToolPart, type RunInfo, type MatchResult } from "./types";

type Props = {
  invoiceId: number;
  rawText: string;
  initialRun: { id: string; messages: UIMessage[]; info: RunInfo; canAct: boolean } | null;
};

export function RunView({ invoiceId, rawText, initialRun }: Props) {
  const fresh = () => ({ id: crypto.randomUUID(), messages: [] as UIMessage[], info: null as RunInfo | null, canAct: true });
  const [session, setSession] = useState(() =>
    initialRun ? { id: initialRun.id, messages: initialRun.messages, info: initialRun.info as RunInfo | null, canAct: initialRun.canAct } : fresh(),
  );
  return (
    <RunSession
      key={session.id}
      invoiceId={invoiceId}
      rawText={rawText}
      {...session}
      onRestart={() => setSession(fresh())}
    />
  );
}

function RunSession({
  id, invoiceId, rawText, messages: initialMessages, info: initialInfo, canAct, onRestart,
}: {
  id: string; invoiceId: number; rawText: string; messages: UIMessage[]; info: RunInfo | null; canAct: boolean;
  onRestart: () => void;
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

  // Started straight from a click (not an effect), so React strict mode can't cancel the request.
  const start = () => sendMessage({ text: `Run the agent on invoice #${invoiceId}` });

  const busy = status === "submitted" || status === "streaming";
  const parts = messages.flatMap((m) => m.parts).filter(isToolPart) as ToolPart[];
  const items = checklistItems(parts);
  const pending = parts.find((p) => p.type === "tool-approve_payment" && p.state === "approval-requested");
  const done = (name: string) => parts.findLast((p) => p.type === `tool-${name}` && p.state === "output-available" && !toolError(p));
  const match = done("three_way_match")?.output as MatchResult | undefined;
  const extracted = done("extract_invoice")?.output as { lines?: { sku: string; description: string }[] } | undefined;
  const names = Object.fromEntries((extracted?.lines ?? []).map((l) => [l.sku, l.description]));
  const vendorMessage = (parts.findLast((p) => p.type === "tool-request_vendor_clarification")?.input?.message as string) ?? null;

  let phase: Phase;
  if (busy) phase = { kind: "running", current: items.findLast((i) => i.icon === "busy")?.text ?? "Starting…" };
  else if (pending) phase = { kind: "awaiting", amount: Number(pending.input?.amount ?? 0), canAct };
  else if (info?.decision) phase = { kind: "decided", decision: info.decision, vendorMessage };
  else if (info?.status === "stopped") phase = { kind: "stopped" };
  else if (info?.status === "step_limit") phase = { kind: "step_limit" };
  else if (error || info?.status === "failed") phase = { kind: "failed", message: info?.error ?? "The connection to the agent was interrupted." };
  else if (info?.status === "running") phase = { kind: "running_elsewhere" };
  else if (messages.length === 0) phase = { kind: "idle" };
  else phase = { kind: "running", current: "Finishing up…" };

  return (
    <div className="space-y-6">
      <AnswerBanner
        phase={phase}
        onStart={start}
        onRefresh={() => router.refresh()}
        onStop={() => stop()}
        onRetry={onRestart}
        onDecide={(approved, reason) => addToolApprovalResponse({ id: pending!.approval!.id, approved, reason })}
      />

      {items.length > 0 && (
        <section className="rounded-xl border bg-white p-5">
          <h2 className="mb-3 font-semibold">What the agent checked</h2>
          <Checklist items={items} />
        </section>
      )}

      {match && (
        <section className="rounded-xl border bg-white p-5">
          <h2 className="mb-3 font-semibold">Ordered vs received vs billed</h2>
          <ComparisonTable result={match} names={names} />
        </section>
      )}

      <section className="space-y-2">
        <details className="rounded-xl border bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium">Show the original invoice</summary>
          <p className="mt-2 text-xs text-slate-500">This is exactly what the supplier sent. The agent treats it as untrusted data.</p>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-slate-50 p-3 font-mono text-xs leading-relaxed">{rawText}</pre>
        </details>
        {messages.length > 0 && (
          <details className="rounded-xl border bg-white p-4">
            <summary className="cursor-pointer text-sm font-medium">Show technical log (for developers)</summary>
            <p className="mt-2 text-xs text-slate-500">Every tool the AI called, with its exact input and output.</p>
            <div className="mt-3"><Timeline messages={messages} /></div>
          </details>
        )}
      </section>
    </div>
  );
}
