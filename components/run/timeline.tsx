"use client";
import { useState } from "react";
import type { UIMessage } from "ai";
import { Braces, Check, Hand, MessageCircle, ShieldExclamationPoint, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { describeProblem, usd } from "@/lib/ui-text";
import { STAGES, TOOL_STAGE } from "@/lib/stages";
import { STAGE_ICON } from "@/components/stage-icons";
import { isToolPart, toolName, toolError, type ToolPart } from "./types";

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Tone = "ok" | "bad" | "wait" | "busy" | "info";

/** The question each tool asks, in plain words. */
function question(name: string, input: O): string {
  switch (name) {
    case "extract_invoice": return "Read the invoice";
    case "get_vendor": return `Is "${input.name ?? "this supplier"}" a known supplier?`;
    case "get_purchase_order": return `What did we order on ${input.poNumber ?? "this PO"}?`;
    case "get_goods_receipt": return `What arrived for ${input.poNumber ?? "this order"}?`;
    case "check_duplicate": return "Have we seen this bill before?";
    case "three_way_match": return "Compare order, delivery and bill";
    case "flag_invoice": return "Set it aside for a person";
    case "request_vendor_clarification": return "Write to the supplier";
    case "approve_payment": return `Pay ${input.amount != null ? usd(Number(input.amount)) : "this bill"}?`;
    default: return name;
  }
}

/** What came back, as one short answer, and whether it was good news. */
function answer(p: ToolPart, names: Record<string, string>): { text: string; tone: Tone; note?: string } {
  const name = toolName(p);
  const err = toolError(p);
  // The exact error is still in the developer { } view; the sentence stays plain.
  if (err) return { text: "This step didn't go through", tone: "bad" };
  if (p.state === "approval-requested") return { text: "Waiting for your OK", tone: "wait" };
  if (p.state === "output-denied") return { text: `You said no${p.approval?.reason ? `: ${p.approval.reason}` : ""}`, tone: "info" };
  if (p.state !== "output-available") return { text: "Working…", tone: "busy" };
  const o = (p.output ?? {}) as O;
  switch (name) {
    case "extract_invoice":
      return {
        text: `${o.vendorName}, ${o.invoiceNumber}, order ${o.poNumber ?? "none"}, ${o.lines?.length ?? 0} items, ${usd(o.total)}`,
        tone: "ok",
        note: o.containsInstructions ? "It contains instructions aimed at the AI. Ignored." : undefined,
      };
    case "get_vendor": return o.found ? { text: `Yes: ${o.vendor.name}`, tone: "ok" } : { text: "No, not in our supplier list", tone: "bad" };
    case "get_purchase_order": return o.found ? { text: `${o.po.lines.length} items, ${o.po.status}`, tone: "ok" } : { text: "No such order", tone: "bad" };
    case "get_goods_receipt": {
      if (!o.found) return { text: "Nothing recorded as delivered", tone: "bad" };
      const n = o.receipts.length;
      return { text: `${n} deliver${n === 1 ? "y" : "ies"} (${o.receipts.map((r: O) => r.grnNumber).join(", ")}), ${o.receivedBySku.length} items`, tone: "ok" };
    }
    case "check_duplicate": return o.duplicate ? { text: `Yes: ${o.reason}`, tone: "bad" } : { text: "No, it's new", tone: "ok" };
    case "three_way_match": {
      const list = (o.discrepancies ?? []) as { type: string; message: string; sku?: string }[];
      if (!list.length) return { text: "Everything matches", tone: "ok" };
      const first = describeProblem(list[0], names, o.lines);
      return { text: list.length > 1 ? `${list.length} problems: ${first}, …` : first, tone: "bad" };
    }
    case "flag_invoice": return { text: "Held for review", tone: "info" };
    case "request_vendor_clarification": return { text: "Draft saved (not sent)", tone: "info", note: typeof p.input?.message === "string" ? p.input.message : undefined };
    case "approve_payment": return { text: `Approved ${usd(o.amount)}`, tone: "ok" };
    default: return { text: "Done", tone: "ok" };
  }
}

const DOT: Record<Tone, string> = {
  ok: "bg-emerald-500 text-white",
  bad: "bg-red-500 text-white",
  wait: "bg-amber-500 text-white",
  info: "bg-slate-300 text-white",
  busy: "bg-white",
};

function Dot({ tone }: { tone: Tone }) {
  if (tone === "busy") return <span className="size-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />;
  const I = tone === "ok" ? Check : tone === "bad" ? X : tone === "wait" ? Hand : null;
  return (
    <span className={cn("flex size-4 items-center justify-center rounded-full", DOT[tone])}>
      {I ? <I className="size-2.5" strokeWidth={3.5} /> : <span className="size-1.5 rounded-full bg-white" />}
    </span>
  );
}

function Step({ part, names }: { part: ToolPart; names: Record<string, string> }) {
  const [raw, setRaw] = useState(false);
  const name = toolName(part);
  const a = answer(part, names);
  return (
    <li className="relative animate-rise pb-4 pl-7 last:pb-0">
      <span className="absolute left-0 top-0.5 z-10 bg-white"><Dot tone={a.tone} /></span>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 text-sm">
          <span className="text-slate-500">{question(name, part.input ?? {})}</span>
          <span className="mx-1.5 text-slate-300">→</span>
          <span className={cn("font-medium", a.tone === "bad" ? "text-red-700" : a.tone === "wait" ? "text-amber-700" : "text-slate-900")}>{a.text}</span>
          {a.note && name === "extract_invoice" && (
            <p className="mt-1 flex items-center gap-1 text-xs text-amber-700"><ShieldExclamationPoint className="size-3.5" /> {a.note}</p>
          )}
          {a.note && name === "request_vendor_clarification" && (
            <blockquote className="mt-1 line-clamp-2 border-l-2 pl-2 text-xs italic text-slate-500" title={a.note}>{a.note}</blockquote>
          )}
        </div>
        <button
          type="button"
          onClick={() => setRaw(!raw)}
          aria-expanded={raw}
          className={cn("flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] transition", raw ? "bg-slate-900 text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700")}
          title="Show the exact input and output"
        >
          <Braces className="size-3" /> {name}
        </button>
      </div>
      {raw && (
        <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-200">
          {JSON.stringify({ input: part.input, output: part.output ?? part.errorText }, null, 2)}
        </pre>
      )}
    </li>
  );
}

/** The run as a story: what the robot asked at each step and what came back, grouped by the 4 steps. */
export function Timeline({ messages }: { messages: UIMessage[] }) {
  const parts = messages.filter((m) => m.role === "assistant").flatMap((m) => m.parts.map((p, i) => ({ key: `${m.id}-${i}`, part: p })));
  const extracted = parts.map((x) => x.part).find((p) => isToolPart(p) && toolName(p) === "extract_invoice" && p.state === "output-available") as ToolPart | undefined;
  const names = Object.fromEntries((((extracted?.output as O)?.lines ?? []) as O[]).map((l) => [l.sku, l.description]));

  // Split into runs of the same stage, so each stage gets one header on the line.
  const groups: { stage: (typeof STAGES)[number] | null; items: typeof parts }[] = [];
  for (const x of parts) {
    const p = x.part;
    if (isToolPart(p) && toolName(p) === "submit_decision") continue;
    if (p.type === "text" ? !p.text.trim() : !isToolPart(p)) continue;
    const key = isToolPart(p) ? TOOL_STAGE[toolName(p)] : undefined;
    const stage = key ? STAGES.find((s) => s.key === key)! : groups.at(-1)?.stage ?? null;
    if (!groups.length || groups.at(-1)!.stage !== stage) groups.push({ stage, items: [] });
    groups.at(-1)!.items.push(x);
  }

  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-0.5 before:bg-slate-200">
      {groups.map((g, gi) => {
        const Icon = g.stage ? STAGE_ICON[g.stage.key] : null;
        return (
          <li key={gi} className="relative">
            {g.stage && Icon && (
              <p className="relative mb-2 flex items-center gap-2 bg-white text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span className="flex size-4 items-center justify-center bg-white"><Icon className="size-4 text-slate-400" /></span>
                {g.stage.title}
              </p>
            )}
            <ol>
              {g.items.map(({ key, part }) =>
                part.type === "text" ? (
                  <li key={key} className="relative pb-4 pl-7 text-xs italic text-slate-500">
                    <MessageCircle className="absolute left-0.5 top-0.5 size-3 bg-white text-slate-400" /> {part.text}
                  </li>
                ) : (
                  <Step key={key} part={part as ToolPart} names={names} />
                ),
              )}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
