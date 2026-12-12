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
import { and, eq, sql } from "drizzle-orm";
import { ArrowLeft, CalendarDays, ClipboardList, FlaskConical, Hash } from "lucide-react";
import { db, schema as s } from "@/lib/db";
import { PayPanel } from "@/components/payment/pay-panel";
import { PaidReceipt } from "@/components/payment/paid-receipt";
import { SupplierMessageCard } from "@/components/payment/supplier-message";
import { PAY_METHODS, isPayMethod } from "@/lib/payments";
import { issuesFor, queryMessage, remittanceMessage } from "@/lib/supplier-message";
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
  // Link the bill to its order page when that order is in this account.
  const order = invoice.poNumber
    ? await db.query.purchaseOrders.findFirst({
        where: and(eq(s.purchaseOrders.userId, user.id), eq(s.purchaseOrders.poNumber, sql`upper(trim(${invoice.poNumber}))`)),
        columns: { id: true, poNumber: true },
      })
    : undefined;
  const billNo = number ?? invoice.invoiceNumber ?? `Bill #${invoice.id}`;

  // What comes after the check: pay an approved bill, show a paid one, or ask the supplier to fix a bad one.
  const [vendor, payment] = await Promise.all([
    invoice.vendorId ? db.query.vendors.findFirst({ where: and(eq(s.vendors.id, invoice.vendorId), eq(s.vendors.userId, user.id)) }) : undefined,
    invoice.status === "paid" ? db.query.payments.findFirst({ where: and(eq(s.payments.invoiceId, invoice.id), eq(s.payments.userId, user.id)) }) : undefined,
  ]);
  const supplierName = vendor?.name ?? name;
  const bill = { supplierName, supplierEmail: vendor?.email || null, invoiceNumber: invoice.invoiceNumber ?? billNo, poNumber: invoice.poNumber, sender: user.name || user.email };
  let next: React.ReactNode = null;
  if (invoice.status === "approved" && invoice.totalCents != null) {
    next = <PayPanel invoiceId={invoice.id} amountCents={invoice.totalCents} supplierName={supplierName} />;
  } else if (invoice.status === "paid" && payment) {
    const method = isPayMethod(payment.method) ? PAY_METHODS[payment.method].label : payment.method;
    next = (
      <>
        <PaidReceipt amountCents={payment.amountCents} paidOn={payment.paidOn} method={method} reference={payment.reference} note={payment.note} />
        <SupplierMessageCard supplierName={supplierName} message={remittanceMessage({ ...bill, amountCents: payment.amountCents, paidOn: payment.paidOn, method, reference: payment.reference })} />
      </>
    );
  } else if (invoice.status === "flagged" || invoice.status === "clarification_requested") {
    const decided = (initialRun?.info.decision?.discrepancies ?? []).map((d) => d.type);
    const matched = ((invoice.matchResult as { discrepancies?: { type: string; message: string }[] } | null)?.discrepancies ?? []);
    next = <SupplierMessageCard supplierName={supplierName} message={queryMessage({ ...bill, totalCents: invoice.totalCents, issues: issuesFor(decided, matched) })} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Link href="/invoices" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="size-4" /> All bills</Link>
        <div className="flex flex-wrap items-center gap-4 rounded-3xl border bg-white p-5 shadow-[0_8px_30px_rgb(15_23_42/0.05)]">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-600 text-lg font-bold text-white shadow-sm">
            {name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="truncate text-xl font-bold tracking-tight">{name}</h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1"><Hash className="size-3.5 text-slate-400" />{billNo}</span>
              {invoice.poNumber && (
                order ? (
                  <Link href={`/orders/${order.id}`} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                    <ClipboardList className="size-3.5" />Order {order.poNumber}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1"><ClipboardList className="size-3.5 text-slate-400" />Order {invoice.poNumber}</span>
                )
              )}
              {invoice.invoiceDate && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5 text-slate-400" />{invoice.invoiceDate}</span>}
            </p>
            {hint && <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-700"><FlaskConical className="size-3" /> Sample bill · {hint}</span>}
          </div>
          <div className="space-y-1 text-right">
            {total ? (
              <p className="text-2xl font-bold tracking-tight tabular-nums">{total}</p>
            ) : (
              <p className="text-xs text-slate-400">Amount appears<br className="hidden sm:block" /> after the check</p>
            )}
            <StatusBadge status={invoice.status} />
          </div>
        </div>
      </div>
      {/* Keyed on the latest run and its status, so a refresh shows a run that progressed elsewhere. */}
      <RunView key={initialRun ? `${initialRun.id}-${initialRun.info.status}` : "none"} invoiceId={invoice.id} rawText={invoice.rawText} initialRun={initialRun} after={next} paid={invoice.status === "paid"} />
    </div>
  );
}
