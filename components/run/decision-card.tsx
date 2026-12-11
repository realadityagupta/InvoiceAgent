import { StatusBadge } from "@/components/status-badge";
import type { Decision } from "@/lib/agent/decision";
import { DiscrepancyList } from "./match-table";

export function DecisionCard({ decision }: { decision: Decision }) {
  return (
    <div className="space-y-3 rounded-lg border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Decision</h3>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          confidence {Math.round(decision.confidence * 100)}% <StatusBadge status={decision.status} />
        </div>
      </div>
      <p className="text-sm">{decision.summary}</p>
      {decision.reasons.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-slate-700">
          {decision.reasons.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
      {decision.discrepancies.length > 0 && <DiscrepancyList items={decision.discrepancies} />}
      <p className="text-sm"><span className="text-slate-500">Recommended action:</span> {decision.recommendedAction}</p>
    </div>
  );
}
