import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STYLES: Record<string, string> = {
  new: "bg-slate-100 text-slate-700",
  processing: "bg-blue-100 text-blue-800",
  running: "bg-blue-100 text-blue-800",
  awaiting_approval: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-800",
  completed: "bg-emerald-100 text-emerald-800",
  flagged: "bg-red-100 text-red-800",
  clarification_requested: "bg-orange-100 text-orange-900",
  held: "bg-purple-100 text-purple-800",
  stopped: "bg-slate-200 text-slate-700",
  failed: "bg-red-100 text-red-800",
  step_limit: "bg-red-100 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("border-transparent font-medium capitalize", STYLES[status] ?? STYLES.new)}>
      {status.replaceAll("_", " ")}
    </Badge>
  );
}
