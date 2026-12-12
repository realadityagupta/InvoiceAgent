import { Suspense } from "react";
import { connection } from "next/server";
import { getInbox } from "@/lib/queries";
import { requireUser } from "@/lib/auth/user";
import { InboxBoard } from "@/components/inbox/inbox-board";
import { PageSkeleton } from "@/components/page-skeleton";
import { StarterGuide } from "@/components/inbox/starter-guide";
import { ensureStarterDemos } from "@/lib/onboarding";
import { PasteInvoiceDialog, ResetDemoButton, UploadInvoiceDialog } from "./inbox-actions";

export default function InboxPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  await connection();
  const user = await requireUser("/invoices");
  await ensureStarterDemos(user.id); // a brand-new account gets 3 demo bills to try
  const invoices = await getInbox(user.id);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bills to check</h1>
          <p className="text-sm text-slate-600">Each card is a bill from a supplier. The coloured edge shows where it stands.</p>
        </div>
        <div className="flex gap-2">
          <UploadInvoiceDialog />
          <PasteInvoiceDialog />
          {/* With no bills, the empty-state card below carries the "Load sample data" button. */}
          {invoices.length > 0 && <ResetDemoButton />}
        </div>
      </div>
      <StarterGuide bills={invoices} />
      {invoices.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white p-10 text-center">
          <p className="text-lg font-semibold">Your account has no bills yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            Load the sample data to get 10 suppliers, their orders and deliveries, and 15 bills with
            different problems to try. It goes into your account only.
          </p>
          <div className="mt-4 flex justify-center"><ResetDemoButton empty /></div>
        </div>
      ) : (
        <InboxBoard initial={invoices} />
      )}
    </div>
  );
}
