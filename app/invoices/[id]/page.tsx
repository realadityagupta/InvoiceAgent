import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageSkeleton } from "@/components/page-skeleton";
import { cookies } from "next/headers";
import type { UIMessage } from "ai";
import { StatusBadge } from "@/components/status-badge";
import { RunView } from "@/components/run/run-view";
import type { RunInfo } from "@/components/run/types";
import { getInvoice, getLatestRun } from "@/lib/queries";
import type { Decision } from "@/lib/agent/decision";

export default function InvoicePage(props: PageProps<"/invoices/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InvoiceRun params={props.params} />
    </Suspense>
  );
}

async function InvoiceRun({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await getInvoice(Number(id));
  if (!invoice) notFound();
  const run = await getLatestRun(invoice.id);
  const sessionId = (await cookies()).get("demo_session")?.value;

  const initialRun = run && {
    id: run.id,
    messages: run.messages as UIMessage[],
    info: { status: run.status, decision: run.decision as Decision | null, error: run.error, traceId: run.traceId } satisfies RunInfo,
    canAct: run.sessionId === sessionId,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{invoice.label}</h1>
        <StatusBadge status={invoice.status} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-slate-500">Invoice document (untrusted input)</h2>
          {invoice.containsInstructions && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
              ⚠ This document contains text addressed to an AI. The agent treats it as data and ignores it.
            </p>
          )}
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border bg-white p-4 font-mono text-xs leading-relaxed">{invoice.rawText}</pre>
        </section>
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-slate-500">Agent run</h2>
          <RunView invoiceId={invoice.id} initialRun={initialRun} />
        </section>
      </div>
    </div>
  );
}
