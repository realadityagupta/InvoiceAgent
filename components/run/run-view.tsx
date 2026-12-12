"use client";
import { useEffect, useState } from "react";
import { Files, FileText, Route, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from "ai";
import { AnswerBanner, type Phase } from "./answer-banner";
import { checklistItems } from "./checklist";
import { Pipeline, type Outcome } from "./pipeline";
import { InvoicePaper } from "@/components/invoice-paper";
import { ComparisonTable } from "./comparison-table";
import { DocumentSet, type DocsData } from "./document-set";
import { Timeline } from "./timeline";
import { isToolPart, toolError, type ToolPart, type RunInfo, type MatchResult } from "./types";

/** The server's own reason (e.g. a daily limit), when a request was refused before the check started. */
function serverMessage(error: Error | undefined): string | null {
  try { return (JSON.parse(error?.message ?? "") as { error?: string }).error ?? null; } catch { return null; }
}

type Props = {
  invoiceId: number;
  rawText: string;
  initialRun: { id: string; messages: UIMessage[]; info: RunInfo; canAct: boolean } | null;
  /** Shown right under the answer once the check is over (pay, paid, or message the supplier). */
  after?: React.ReactNode;
  paid?: boolean;
};

export function RunView({ invoiceId, rawText, initialRun, after, paid }: Props) {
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
      after={after}
      paid={paid}
      onRestart={() => setSession(fresh())}
    />
  );
}

function RunSession({
  id, invoiceId, rawText, messages: initialMessages, info: initialInfo, canAct, onRestart, after, paid,
}: {
  id: string; invoiceId: number; rawText: string; messages: UIMessage[]; info: RunInfo | null; canAct: boolean; after?: React.ReactNode; paid?: boolean;
  onRestart: () => void;
}) {
  const router = useRouter();
  const [info, setInfo] = useState<RunInfo | null>(initialInfo);
  // Open before a check starts, so people see what they're about to check.
  const [showBill, setShowBill] = useState(initialMessages.length === 0);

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
  const docs: DocsData = {
    invoice: done("extract_invoice")?.output as DocsData["invoice"],
    po: done("get_purchase_order")?.output as DocsData["po"],
    delivery: done("get_goods_receipt")?.output as DocsData["delivery"],
  };
  const names = Object.fromEntries((docs.invoice?.lines ?? []).map((l) => [l.sku, l.description]));
  // The paper being read right now gets a scan line.
  const working = busy ? parts.findLast((p) => p.state === "input-streaming" || p.state === "input-available") : undefined;
  const scanning = ({
    "tool-extract_invoice": ["invoice"], "tool-get_purchase_order": ["po"], "tool-get_goods_receipt": ["delivery"],
    "tool-three_way_match": ["po", "delivery", "invoice"],
  } as Record<string, ("invoice" | "po" | "delivery")[]>)[working?.type ?? ""] ?? [];
  const vendorMessage = (parts.findLast((p) => p.type === "tool-request_vendor_clarification")?.input?.message as string) ?? null;

  let phase: Phase;
  if (busy) phase = { kind: "running", current: items.findLast((i) => i.icon === "busy")?.text ?? "Starting…" };
  else if (pending) phase = { kind: "awaiting", amount: Number(pending.input?.amount ?? 0), canAct };
  else if (info?.decision) phase = { kind: "decided", decision: info.decision, vendorMessage, paid };
  else if (info?.status === "stopped") phase = { kind: "stopped" };
  else if (info?.status === "step_limit") phase = { kind: "step_limit" };
  else if (error || info?.status === "failed") phase = { kind: "failed", message: info?.error ?? serverMessage(error) ?? "The connection to the agent was interrupted." };
  else if (info?.status === "running") phase = { kind: "running_elsewhere" };
  else if (messages.length === 0) phase = { kind: "idle" };
  else phase = { kind: "running", current: "Finishing up…" };

  const outcome: Outcome =
    phase.kind === "awaiting" ? "wait"
    : phase.kind === "decided" ? (phase.decision.status === "approved" ? "ok" : phase.decision.status === "held" ? "wait" : "bad")
    : null;

  // A check running in another tab: keep reloading server data until it finishes.
  const elsewhere = phase.kind === "running_elsewhere";
  useEffect(() => {
    if (!elsewhere) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [elsewhere, router]);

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

      {/* Only once this check is decided: a new check in progress hides the old next step. */}
      {phase.kind === "decided" && after}

      {phase.kind !== "idle" && <Pipeline items={items} running={busy} outcome={outcome} />}

      {match && (
        <section className="animate-pop rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><Scale className="size-5 text-slate-500" /> Ordered vs. arrived vs. billed</h2>
          <p className="mb-3 text-xs text-slate-500">One row per item. Values that match are faded, so only the differences stand out.</p>
          <ComparisonTable
            result={match}
            names={names}
            docs={{ po: docs.po?.po?.poNumber, delivery: docs.delivery?.receipts.map((r) => r.grnNumber).join(", "), invoice: docs.invoice?.invoiceNumber }}
          />
        </section>
      )}

      {phase.kind !== "idle" && (docs.invoice || busy) && (
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><Files className="size-5 text-slate-500" /> The three papers</h2>
          <p className="mb-4 text-xs text-slate-500">Our order, the delivery note and the supplier&apos;s bill. Point at an item to find it on all three.</p>
          <DocumentSet data={docs} match={match} scanning={scanning} />
        </section>
      )}

      <section className="space-y-2">
        <details className="group rounded-2xl border bg-white p-4" open={showBill} onToggle={(e) => setShowBill(e.currentTarget.open)}>
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><FileText className="size-4 text-slate-500" /> The bill the supplier sent</summary>
          <p className="mt-1 text-xs text-slate-500">Laid out from exactly what the supplier sent. The robot treats everything on it as untrusted.</p>
          <div className="mt-4"><InvoicePaper raw={rawText} /></div>
        </details>
        {messages.length > 0 && (
          <details className="rounded-2xl border bg-white p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><Route className="size-4 text-slate-500" /> How the check went, step by step</summary>
            <p className="mt-1 text-xs text-slate-500">Every question the robot asked and what came back. Developers: press a <code>{"{ }"}</code> tag for the exact input and output.</p>
            <div className="mt-4"><Timeline messages={messages} /></div>
          </details>
        )}
      </section>
    </div>
  );
}
