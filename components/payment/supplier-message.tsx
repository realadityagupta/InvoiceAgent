"use client";
import { useState } from "react";
import { Check, Copy, Mail, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { mailtoHref, type SupplierMessage } from "@/lib/supplier-message";

/** A ready-to-send message the user can edit, copy or open in their email app. Never sent by BillBot. */
export function SupplierMessageCard({ message, supplierName }: { message: SupplierMessage; supplierName: string }) {
  const [body, setBody] = useState(message.body);
  const [subject, setSubject] = useState(message.subject);
  const [copied, setCopied] = useState(false);
  const query = message.kind === "query";

  const copy = async () => {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="animate-rise rounded-3xl border bg-white p-5 shadow-[0_8px_30px_rgb(15_23_42/0.05)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", query ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600")}>
            {query ? <MessageSquareText className="size-4" /> : <Send className="size-4" />}
          </span>
          <div>
            <h2 className="font-semibold">{query ? `Ask ${supplierName} to fix the bill` : `Tell ${supplierName} it's paid`}</h2>
            <p className="text-xs text-slate-500">
              {query ? "A polite message listing exactly what's wrong." : "A payment confirmation, so they can match the money to their invoice."} Edit it if you like. BillBot never sends it for you.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-slate-200">
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center border-b text-sm">
          <span className="px-3 py-2 text-xs text-slate-400">To</span>
          <span className={cn("truncate px-3 py-2", !message.to && "text-slate-400 italic")}>{message.to || "No email saved for this supplier"}</span>
        </div>
        <label className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center border-b text-sm">
          <span className="px-3 py-2 text-xs text-slate-400">Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className="px-3 py-2 font-medium outline-none focus:bg-slate-50" />
        </label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={Math.min(14, body.split("\n").length + 1)}
          aria-label="Message"
          className="block w-full resize-y bg-slate-50/50 px-3 py-3 text-sm leading-relaxed text-slate-700 outline-none focus:bg-white"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" onClick={copy}>
          {copied ? <><Check className="size-4 text-emerald-600" /> Copied</> : <><Copy className="size-4" /> Copy message</>}
        </Button>
        {message.to && (
          <a href={mailtoHref({ ...message, subject, body })} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/80">
            <Mail className="size-4" /> Open in email app
          </a>
        )}
      </div>
    </section>
  );
}
