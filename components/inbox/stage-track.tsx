import { Check, Hand, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGES } from "@/lib/stages";
import { STAGE_ICON } from "@/components/stage-icons";

export type TrackEnd = "ok" | "bad" | "wait" | null;

/**
 * Four little steps in a row. `active` is the stage being worked on (-1 = not started),
 * `done` = how many stages are finished, `end` colours the last one once a decision exists.
 */
export function StageTrack({ active, done, end }: { active: number; done: number; end: TrackEnd }) {
  return (
    <ol className="flex items-center" aria-label={`Step ${Math.min(done + 1, 4)} of 4`}>
      {STAGES.map((s, i) => {
        const Icon = STAGE_ICON[s.key];
        const isDone = i < done;
        const isActive = i === active;
        const last = i === STAGES.length - 1;
        const endCls = last && isDone && end ? { ok: "bg-emerald-500", bad: "bg-red-500", wait: "bg-amber-500" }[end] : "bg-emerald-500";
        const EndIcon = last && end === "bad" ? X : last && end === "wait" ? Hand : Check;
        return (
          <li key={s.key} className={cn("flex items-center", !last && "flex-1")} title={s.title}>
            <span
              className={cn(
                "relative flex size-7 shrink-0 items-center justify-center rounded-full transition-all duration-500",
                isDone ? cn(endCls, "text-white animate-pop") : isActive ? "bg-blue-600 text-white animate-glow" : "bg-slate-100 text-slate-400",
              )}
            >
              {isDone ? <EndIcon className="size-4" strokeWidth={3} /> : <Icon className={cn("size-3.5", isActive && "animate-bob")} />}
            </span>
            {!last && (
              <span className="relative mx-1 h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span className={cn("absolute inset-y-0 left-0 rounded-full bg-emerald-400 transition-all duration-700", isDone ? "w-full" : "w-0")} />
                {isActive && <span className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 animate-travel rounded-full bg-blue-500" />}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
