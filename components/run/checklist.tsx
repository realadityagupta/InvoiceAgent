import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import { toolName, toolError, type ToolPart } from "./types";

type Icon = "ok" | "bad" | "warn" | "wait" | "busy" | "info";
export type CheckItem = { key: string; icon: Icon; text: string };

const RUNNING_TEXT: Record<string, string> = {
  extract_invoice: "Reading the invoice…",
  get_vendor: "Looking up the supplier…",
  get_purchase_order: "Finding what we ordered…",
  get_goods_receipt: "Finding what arrived…",
  check_duplicate: "Checking it isn't a duplicate bill…",
  three_way_match: "Comparing ordered, received and billed…",
  flag_invoice: "Setting the invoice aside for review…",
  request_vendor_clarification: "Drafting a message to the supplier…",
  approve_payment: "Preparing the payment for your approval…",
};

/** Turns the agent's tool calls into plain sentences. */
export function checklistItems(parts: ToolPart[]): CheckItem[] {
  const items: CheckItem[] = [];
  for (const p of parts) {
    const name = toolName(p);
    if (name === "submit_decision") continue;
    const key = p.toolCallId;
    const err = toolError(p);
    const o = (p.output ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (err) { items.push({ key, icon: "bad", text: `Couldn't complete a check: ${err.replace(/^\w+ failed: /, "")}` }); continue; }
    if (p.state === "approval-requested") { items.push({ key, icon: "wait", text: "Waiting for your approval" }); continue; }
    if (p.state === "output-denied") { items.push({ key, icon: "info", text: "You rejected the payment" }); continue; }
    if (p.state !== "output-available") { items.push({ key, icon: "busy", text: RUNNING_TEXT[name] ?? "Working…" }); continue; }

    switch (name) {
      case "extract_invoice":
        items.push({ key, icon: "ok", text: `Read the invoice: ${o.lines?.length ?? 0} item(s), total ${usd(o.total)}` });
        if (o.containsInstructions) items.push({ key: key + "-warn", icon: "warn", text: "The invoice contains hidden instructions to the AI. They were ignored." });
        break;
      case "get_vendor":
        items.push(o.found ? { key, icon: "ok", text: `Supplier is known: ${o.vendor.name}` } : { key, icon: "bad", text: "Supplier is not in our supplier list" });
        break;
      case "get_purchase_order":
        items.push(o.found ? { key, icon: "ok", text: `Found what we ordered (${o.po.poNumber})` } : { key, icon: "bad", text: "No matching purchase order found" });
        break;
      case "get_goods_receipt":
        items.push(o.found ? { key, icon: "ok", text: "Found what arrived at the warehouse" } : { key, icon: "bad", text: "Nothing has been recorded as delivered" });
        break;
      case "check_duplicate":
        items.push(o.duplicate ? { key, icon: "bad", text: `Already billed before: ${o.reason}` } : { key, icon: "ok", text: "Not a duplicate bill" });
        break;
      case "three_way_match": {
        const n = o.discrepancies?.length ?? 0;
        items.push(n === 0 ? { key, icon: "ok", text: "Prices, quantities and totals all match" } : { key, icon: "bad", text: `Found ${n} problem${n > 1 ? "s" : ""} comparing ordered, received and billed` });
        break;
      }
      case "flag_invoice": items.push({ key, icon: "info", text: "Set the invoice aside for a person to review" }); break;
      case "request_vendor_clarification": items.push({ key, icon: "info", text: "Drafted a message asking the supplier to fix it" }); break;
      case "approve_payment": items.push({ key, icon: "ok", text: `You approved the payment of ${usd(o.amount)}` }); break;
      default: items.push({ key, icon: "ok", text: name });
    }
  }
  return items;
}

const ICONS: Record<Icon, { char: string; cls: string }> = {
  ok: { char: "✓", cls: "bg-emerald-100 text-emerald-700" },
  bad: { char: "✗", cls: "bg-red-100 text-red-700" },
  warn: { char: "!", cls: "bg-amber-100 text-amber-800" },
  wait: { char: "⏸", cls: "bg-amber-100 text-amber-800" },
  info: { char: "•", cls: "bg-slate-100 text-slate-600" },
  busy: { char: "", cls: "" },
};

export function Checklist({ items }: { items: CheckItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.key} className="flex items-start gap-3 text-sm">
          {it.icon === "busy" ? (
            <span className="mt-0.5 inline-block size-5 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          ) : (
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold", ICONS[it.icon].cls)}>{ICONS[it.icon].char}</span>
          )}
          <span className={cn(it.icon === "bad" && "text-red-800", it.icon === "warn" && "text-amber-900")}>{it.text}</span>
        </li>
      ))}
    </ul>
  );
}
