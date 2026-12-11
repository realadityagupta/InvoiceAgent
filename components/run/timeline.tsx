import type { UIMessage } from "ai";
import { cn } from "@/lib/utils";
import { MatchTable, DiscrepancyList } from "./match-table";
import { isToolPart, toolName, toolError, type ToolPart, type MatchResult } from "./types";

const LABELS: Record<string, string> = {
  extract_invoice: "Extract invoice fields",
  get_vendor: "Look up vendor",
  get_purchase_order: "Fetch purchase order",
  get_goods_receipt: "Fetch goods receipt",
  check_duplicate: "Check for duplicates",
  three_way_match: "Three-way match",
  flag_invoice: "Flag invoice",
  request_vendor_clarification: "Draft vendor clarification",
  approve_payment: "Approve payment",
};

function StateIcon({ part }: { part: ToolPart }) {
  const err = toolError(part);
  if (err) return <span className="text-red-600">✗</span>;
  if (part.state === "output-available") return <span className="text-emerald-600">✓</span>;
  if (part.state === "approval-requested") return <span className="text-amber-600">⏸</span>;
  if (part.state === "output-denied") return <span className="text-purple-600">⊘</span>;
  return <span className="inline-block size-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />;
}

function summary(part: ToolPart): string | null {
  const o = part.output as Record<string, unknown> | undefined;
  const name = toolName(part);
  if (!o || toolError(part)) return null;
  if (name === "extract_invoice") return `${o.vendorName} · ${o.invoiceNumber} · PO ${o.poNumber ?? "none"} · total $${o.total}${o.containsInstructions ? " · ⚠ contains embedded instructions" : ""}`;
  if (name === "get_vendor") return o.found ? `Found: ${(o.vendor as { name: string }).name}` : "Vendor not found in vendor master";
  if (name === "get_purchase_order") return o.found ? `Found ${(o.po as { poNumber: string }).poNumber}` : "PO not found";
  if (name === "get_goods_receipt") return o.found ? `${(o.receipts as unknown[]).length} receipt(s)` : "No goods receipt";
  if (name === "check_duplicate") return o.duplicate ? `Duplicate: ${o.reason}` : "No duplicate";
  if (name === "approve_payment") return `Payment of $${o.amount} approved`;
  if (name === "flag_invoice") return "Flagged for AP review";
  return null;
}

function ToolStep({ part, index }: { part: ToolPart; index: number }) {
  const name = toolName(part);
  const err = toolError(part);
  const sum = summary(part);
  return (
    <li className={cn("rounded-md border bg-white p-3", err && "border-red-200", part.state === "approval-requested" && "border-amber-300")}>
      <div className="flex items-center gap-2 text-sm">
        <StateIcon part={part} />
        <span className="text-xs text-slate-400">#{index}</span>
        <span className="font-medium">{LABELS[name] ?? name}</span>
        <code className="text-xs text-slate-400">{name}</code>
      </div>
      {sum && <p className={cn("mt-1 text-sm text-slate-600", sum.includes("⚠") && "text-amber-700")}>{sum}</p>}
      {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
      {part.state === "approval-requested" && <p className="mt-1 text-sm text-amber-700">Waiting for your approval (see panel above).</p>}
      {part.state === "output-denied" && <p className="mt-1 text-sm text-purple-700">Rejected by a human{part.approval?.reason ? `: ${part.approval.reason}` : ""}.</p>}

      {name === "three_way_match" && part.state === "output-available" && !err && (
        <div className="mt-3"><MatchTable result={part.output as MatchResult} /></div>
      )}
      {name === "flag_invoice" && part.input?.discrepancies != null && (
        <div className="mt-2"><DiscrepancyList items={part.input.discrepancies as { type: string; message: string }[]} /></div>
      )}
      {name === "request_vendor_clarification" && typeof part.input?.message === "string" && (
        <blockquote className="mt-2 border-l-2 pl-3 text-sm italic text-slate-600">{part.input.message}</blockquote>
      )}

      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer select-none">Input / output</summary>
        <pre className="mt-1 max-h-64 overflow-auto rounded bg-slate-50 p-2">{JSON.stringify({ input: part.input, output: part.output ?? part.errorText }, null, 2)}</pre>
      </details>
    </li>
  );
}

/** Live list of what the agent is doing: its short notes and every tool call as it streams. */
export function Timeline({ messages }: { messages: UIMessage[] }) {
  let n = 0;
  const items = messages
    .filter((m) => m.role === "assistant")
    .flatMap((m) => m.parts.map((p, i) => ({ key: `${m.id}-${i}`, part: p })));
  return (
    <ol className="space-y-2">
      {items.map(({ key, part }) => {
        if (part.type === "text" && part.text.trim()) {
          return <li key={key} className="px-1 text-sm text-slate-600">💬 {part.text}</li>;
        }
        if (isToolPart(part) && toolName(part) !== "submit_decision") {
          return <ToolStep key={key} part={part} index={++n} />;
        }
        return null;
      })}
    </ol>
  );
}
