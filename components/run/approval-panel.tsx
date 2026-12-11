"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Human-in-the-loop: the payment only executes after Approve. Reject requires a reason. */
export function ApprovalPanel({
  amount, invoiceId, disabled, onDecide,
}: {
  amount: number; invoiceId: number; disabled?: boolean;
  onDecide: (approved: boolean, reason?: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="rounded-lg border-2 border-amber-300 bg-amber-50 p-4">
      <p className="font-semibold text-amber-900">Approval needed: pay ${amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} for invoice #{invoiceId}?</p>
      <p className="mt-1 text-sm text-amber-900/80">All checks passed. Nothing is paid until you approve.</p>
      {disabled ? (
        <p className="mt-3 text-sm text-slate-600">This run was started in another browser session, so only that session can approve it.</p>
      ) : rejecting ? (
        <div className="mt-3 space-y-2">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you rejecting this payment?" rows={2} />
          <div className="flex gap-2">
            <Button variant="destructive" disabled={reason.trim().length < 3} onClick={() => onDecide(false, reason.trim())}>Reject and hold</Button>
            <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button onClick={() => onDecide(true)}>Approve payment</Button>
          <Button variant="outline" onClick={() => setRejecting(true)}>Reject…</Button>
        </div>
      )}
    </div>
  );
}
