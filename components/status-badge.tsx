import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusText } from "@/lib/ui-text";
import { STATUS_ICON, TONE_SOFT } from "@/components/status-meta";

export { TONE_SOFT as TONE };

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { label, tone } = statusText(status);
  const Icon = STATUS_ICON[status];
  const spinning = status === "processing" || status === "running";
  return (
    <Badge variant="outline" className={cn("gap-1 border-transparent font-medium", TONE_SOFT[tone], className)}>
      {Icon && <Icon className={cn("size-3.5", spinning && "animate-spin")} />}
      {label}
    </Badge>
  );
}
