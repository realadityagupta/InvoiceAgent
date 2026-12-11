import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusText, type Tone } from "@/lib/ui-text";

export const TONE: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-900",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-800",
  orange: "bg-orange-100 text-orange-900",
  purple: "bg-purple-100 text-purple-800",
};

export function StatusBadge({ status }: { status: string }) {
  const { label, tone } = statusText(status);
  return (
    <Badge variant="outline" className={cn("border-transparent font-medium", TONE[tone])}>
      {label}
    </Badge>
  );
}
