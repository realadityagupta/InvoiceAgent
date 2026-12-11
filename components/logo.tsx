import Link from "next/link";
import { RobotHead } from "@/components/robot-head";
import { cn } from "@/lib/utils";

export const BRAND = "BillBot";

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2", className)} aria-label={`${BRAND} home`}>
      <RobotHead size={34} track="none" className="drop-shadow-sm transition group-hover:rotate-[-8deg]" />
      <span className={cn("text-lg font-bold tracking-tight", light ? "text-white" : "text-slate-900")}>
        Bill<span className="text-blue-600">Bot</span>
      </span>
    </Link>
  );
}
