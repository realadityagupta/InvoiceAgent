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
          <p className="text-sm text-slate-600">Shared demo data. Open an invoice to run the agent.</p>
        </div>
        <div className="flex gap-2">
          <PasteInvoiceDialog />
          <ResetDemoButton />
        </div>
      </div>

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
                <TableHead>Invoice</TableHead>
                <TableHead>Total</TableHead>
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
                  <TableCell>{money(i.totalCents)}</TableCell>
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
