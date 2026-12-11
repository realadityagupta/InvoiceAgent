import { Suspense } from "react";
import { connection } from "next/server";
import { getInbox } from "@/lib/queries";
import { InboxBoard } from "@/components/inbox/inbox-board";
import { PageSkeleton } from "@/components/page-skeleton";
import { PasteInvoiceDialog, ResetDemoButton } from "./inbox-actions";

export default function InboxPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  await connection();
  const invoices = await getInbox();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bills to check</h1>
          <p className="text-sm text-slate-600">Each card is a bill from a supplier. The coloured edge shows where it stands.</p>
        </div>
        <div className="flex gap-2">
          <PasteInvoiceDialog />
          <ResetDemoButton />
        </div>
      </div>
      <InboxBoard initial={invoices} />
    </div>
  );
}
