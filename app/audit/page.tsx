import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageSkeleton } from "@/components/page-skeleton";
import { listAudit } from "@/lib/queries";
import { auditSentence } from "@/lib/ui-text";

const WHO: Record<string, string> = { agent: "🤖 Agent", human: "🧑 Person", system: "⚙️ System" };

export default function AuditPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="text-sm text-slate-600">A permanent record of everything the agent and people did, newest first. Entries are never edited or deleted.</p>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <AuditTable />
      </Suspense>
    </div>
  );
}

async function AuditTable() {
  await connection();
  const rows = await listAudit();
  if (!rows.length) return <p className="rounded-md border bg-white p-6 text-sm text-slate-600">No events yet.</p>;
  return (
    <div className="rounded-md border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When (UTC)</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What happened</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="whitespace-nowrap text-xs text-slate-500">{r.createdAt.toISOString().replace("T", " ").slice(0, 19)}</TableCell>
              <TableCell className="whitespace-nowrap text-xs">{WHO[r.actor] ?? r.actor}</TableCell>
              <TableCell className="text-sm">
                {r.invoiceId ? (
                  <Link className="hover:underline" href={`/invoices/${r.invoiceId}`}>{auditSentence(r.action, r.invoiceId, r.details as Record<string, unknown> | null)}</Link>
                ) : (
                  auditSentence(r.action, r.invoiceId, r.details as Record<string, unknown> | null)
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
