import { Suspense } from "react";
import Link from "next/link";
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

  const total = invoice.totalCents != null ? `$${(invoice.totalCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <Link href="/invoices" className="text-sm text-slate-500 hover:text-slate-800">← Back to inbox</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{invoice.label}</h1>
          <StatusBadge status={invoice.status} />
        </div>
        <p className="text-sm text-slate-500">
          Invoice #{invoice.id}{invoice.invoiceNumber ? ` · ${invoice.invoiceNumber}` : ""}{invoice.poNumber ? ` · order ${invoice.poNumber}` : ""}{total ? ` · ${total}` : ""}
        </p>
      </div>
      {/* Keyed on the latest run so "Refresh" shows a newer run started elsewhere. */}
      <RunView key={initialRun?.id ?? "none"} invoiceId={invoice.id} rawText={invoice.rawText} initialRun={initialRun} />
    </div>
  );
}
