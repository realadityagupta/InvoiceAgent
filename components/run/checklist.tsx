import { cn } from "@/lib/utils";
import { describeProblem, usd } from "@/lib/ui-text";
import { toolName, toolError, type ToolPart } from "./types";

type Icon = "ok" | "bad" | "warn" | "wait" | "busy" | "info";
/** `text` is the full sentence; `chip` is the 1-3 word version shown in the step strip. */
export type CheckItem = { key: string; icon: Icon; text: string; chip?: string; tool?: string };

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
  let names: Record<string, string> = {};
  for (const p of parts) {
    const name = toolName(p);
    if (name === "submit_decision") continue;
    const before = items.length;
    pushFor(p, name);
    for (const it of items.slice(before)) it.tool = name;
  }
  return items;

  function pushFor(p: ToolPart, name: string) {
    const key = p.toolCallId;
    const err = toolError(p);
    const o = (p.output ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    // The raw tool error is for developers (see the step-by-step timeline); people get a plain sentence.
    if (err) { items.push({ key, icon: "warn", text: "This step didn't go through, so it isn't counted as checked.", chip: "Didn't go through" }); return; }
    if (p.state === "approval-requested") { items.push({ key, icon: "wait", text: "Waiting for your approval", chip: "Waiting for your OK" }); return; }
    if (p.state === "output-denied") { items.push({ key, icon: "info", text: "You rejected the payment", chip: "You said no" }); return; }
    if (p.state !== "output-available") { items.push({ key, icon: "busy", text: RUNNING_TEXT[name] ?? "Working…" }); return; }

    switch (name) {
      case "extract_invoice":
        names = Object.fromEntries(((o.lines ?? []) as { sku: string; description: string }[]).map((l) => [l.sku, l.description]));
        items.push({ key, icon: "ok", text: `Read the invoice: ${o.lines?.length ?? 0} item(s), total ${usd(o.total)}`, chip: `${o.lines?.length ?? 0} items · ${usd(o.total)}` });
        if (o.containsInstructions) items.push({ key: key + "-warn", icon: "warn", text: "The invoice contains hidden instructions to the AI. They were ignored.", chip: "Hidden AI instructions ignored" });
        break;
      case "get_vendor":
        items.push(o.found ? { key, icon: "ok", text: `Supplier is known: ${o.vendor.name}`, chip: "Known supplier" } : { key, icon: "bad", text: "Supplier is not in our supplier list", chip: "Unknown supplier" });
        break;
      case "get_purchase_order":
        items.push(o.found ? { key, icon: "ok", text: `Found what we ordered (${o.po.poNumber})`, chip: o.po.poNumber } : { key, icon: "bad", text: "No matching purchase order found", chip: "No order" });
        break;
      case "get_goods_receipt":
        items.push(o.found ? { key, icon: "ok", text: "Found what arrived at the warehouse", chip: "Delivery" } : { key, icon: "bad", text: "Nothing has been recorded as delivered", chip: "No delivery" });
        break;
      case "check_duplicate":
        items.push(o.duplicate ? { key, icon: "bad", text: `Already billed before: ${o.reason}`, chip: "Billed before" } : { key, icon: "ok", text: "Not a duplicate bill", chip: "Not a repeat" });
        break;
      case "three_way_match": {
        const list = (o.discrepancies ?? []) as { type: string; message: string; sku?: string }[];
        if (!list.length) items.push({ key, icon: "ok", text: "Prices, quantities and totals all match", chip: "Everything matches" });
        list.forEach((d, n) => {
          const text = describeProblem(d, names, o.lines);
          items.push({ key: `${key}-${n}`, icon: "bad", text, chip: text });
        });
        break;
      }
      case "flag_invoice": items.push({ key, icon: "info", text: "Set the invoice aside for a person to review", chip: "Held for review" }); break;
      case "request_vendor_clarification": items.push({ key, icon: "info", text: "Drafted a message asking the supplier to fix it", chip: "Note to supplier drafted" }); break;
      case "approve_payment": items.push({ key, icon: "ok", text: `You approved the payment of ${usd(o.amount)}`, chip: `Paid ${usd(o.amount)}` }); break;
      default: items.push({ key, icon: "ok", text: name });
    }
  }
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
