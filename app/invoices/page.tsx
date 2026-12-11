import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/status-badge";
import { Suspense } from "react";
import { connection } from "next/server";
import { listInvoices } from "@/lib/queries";
import { PageSkeleton } from "@/components/page-skeleton";
import { PasteInvoiceDialog, ResetDemoButton } from "./inbox-actions";

const money = (c: number | null) => (c == null ? "-" : `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`);

export default function InboxPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  await connection();
  const invoices = await listInvoices();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Invoice inbox</h1>
          <p className="text-sm text-slate-600">Each row is a bill from a supplier. Open one and press <b>Check this invoice</b>.</p>
        </div>
        <div className="flex gap-2">
          <PasteInvoiceDialog />
          <ResetDemoButton />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Needs your approval", invoices.filter((i) => i.status === "awaiting_approval").length, "text-amber-700"],
          ["Problem found", invoices.filter((i) => ["flagged", "clarification_requested"].includes(i.status)).length, "text-red-700"],
          ["Approved", invoices.filter((i) => i.status === "approved").length, "text-emerald-700"],
          ["Not checked yet", invoices.filter((i) => i.status === "new").length, "text-slate-700"],
        ].map(([label, n, cls]) => (
          <div key={label as string} className="rounded-lg border bg-white p-3">
            <p className={`text-2xl font-semibold ${cls}`}>{n}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        This is a shared demo: everyone sees the same invoices. The words in brackets hint at what each sample tests.
      </p>

      {invoices.length === 0 ? (
        <div className="rounded-md border bg-white p-8 text-center text-sm text-slate-600">
          No invoices yet. Press <b>Reset demo</b> to load the samples, or paste one.
        </div>
      ) : (
        <div className="rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Supplier bill</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="text-slate-500">{i.id}</TableCell>
                  <TableCell>
                    <Link href={`/invoices/${i.id}`} className="font-medium hover:underline">{i.label}</Link>
                  </TableCell>
                  <TableCell>{i.totalCents == null ? <span className="text-slate-400">known after check</span> : money(i.totalCents)}</TableCell>
                  <TableCell><StatusBadge status={i.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
