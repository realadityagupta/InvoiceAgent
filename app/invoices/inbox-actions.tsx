"use client";
import { useActionState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createInvoiceFromText, resetDemo } from "./actions";

export function PasteInvoiceDialog() {
  const [state, action, pending] = useActionState(createInvoiceFromText, null);
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Paste invoice text</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste an invoice</DialogTitle>
          <DialogDescription>
            Plain text from a supplier invoice. The agent will extract it, look up the PO and receipt, and decide.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-3">
          <Textarea name="text" rows={12} className="font-mono text-xs" placeholder={"INVOICE\nFrom: Acme Steel Ltd\nInvoice No: INV-2001\nPO Reference: PO-2002\n..."} />
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Create and open"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResetDemoButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (confirm("Reset the shared demo data? All runs and pasted invoices will be removed.")) start(() => resetDemo());
      }}
    >
      {pending ? "Resetting…" : "Reset demo"}
    </Button>
  );
}
