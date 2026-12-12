import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageSkeleton } from "@/components/page-skeleton";
import type { UIMessage } from "ai";
import { StatusBadge } from "@/components/status-badge";
import { RunView } from "@/components/run/run-view";
import type { RunInfo } from "@/components/run/types";
import { getInvoice, getLatestRun, reapStaleRuns } from "@/lib/queries";
import { parseLabel } from "@/lib/stages";
import { requireUser } from "@/lib/auth/user";
import { ArrowLeft, FlaskConical } from "lucide-react";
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
  // Anything but a plain positive number (e.g. /invoices/abc) is simply not a bill.
  if (!/^\d{1,9}$/.test(id) || Number(id) < 1) notFound();
  const user = await requireUser(`/invoices/${id}`);
  await reapStaleRuns();
  // Another account's bill is "not found", so ids reveal nothing about other workspaces.
  const invoice = await getInvoice(Number(id), user.id);
  if (!invoice) notFound();
  const run = await getLatestRun(invoice.id);

  const initialRun = run && {
    id: run.id,
    messages: run.messages as UIMessage[],
    info: { status: run.status, decision: run.decision as Decision | null, error: run.error, traceId: run.traceId } satisfies RunInfo,
    canAct: run.userId === user.id,
  };

  const total = invoice.totalCents != null ? `$${(invoice.totalCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : null;

  const { name, number, hint } = parseLabel(invoice.label);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Link href="/invoices" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="size-4" /> All bills</Link>
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-4 shadow-sm">
          <span className="flex size-12 items-center justify-center rounded-xl bg-slate-900 text-xl font-bold text-white">{name.charAt(0)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{name}</h1>
            <p className="text-sm text-slate-500">
              {number ?? invoice.invoiceNumber ?? `Bill #${invoice.id}`}{invoice.poNumber ? ` · order ${invoice.poNumber}` : ""}
            </p>
            {hint && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-700"><FlaskConical className="size-3" /> Tests: {hint}</span>}
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tabular-nums">{total ?? <span className="text-slate-300">$ ?</span>}</p>
            <StatusBadge status={invoice.status} />
          </div>
        </div>
      </div>
      {/* Keyed on the latest run and its status, so a refresh shows a run that progressed elsewhere. */}
      <RunView key={initialRun ? `${initialRun.id}-${initialRun.info.status}` : "none"} invoiceId={invoice.id} rawText={invoice.rawText} initialRun={initialRun} />
    </div>
  );
}
