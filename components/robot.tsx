import { cn } from "@/lib/utils";
import { RobotHead } from "@/components/robot-head";

export type Mood = "idle" | "thinking" | "happy" | "worried" | "waiting" | "sleepy";

// Body motion per mood; the face itself (eyes, rim colour) shows the rest.
const MOTION: Record<Mood, string> = {
  idle: "animate-float",
  thinking: "animate-bob",
  happy: "animate-hop",
  worried: "animate-shake",
  waiting: "animate-tilt",
  sleepy: "animate-float",
};

/** BillBot with a speech bubble. Its eyes follow the pointer; its face shows its mood. */
export function Robot({ mood, size = "md", children, className, dark }: { mood: Mood; size?: "sm" | "md" | "lg"; children?: React.ReactNode; className?: string; dark?: boolean }) {
  const px = { sm: 44, md: 60, lg: 84 }[size];
  return (
    <div className={cn("flex items-start gap-4", className)}>
      <div className={cn("relative shrink-0 drop-shadow-md", MOTION[mood])}>
        <RobotHead mood={mood} size={px} />
      </div>
      {children && (
        <div className={cn("relative min-w-0 flex-1 rounded-2xl border px-4 py-3 shadow-sm", dark ? "border-slate-700 bg-slate-800" : "bg-white")}>
          <span className={cn("absolute -left-[7px] top-5 size-3 rotate-45 border-b border-l", dark ? "border-slate-700 bg-slate-800" : "bg-white")} aria-hidden />
          {children}
        </div>
      )}
    </div>
  );
}

/** Three bouncing dots: "I'm working on it". */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 align-middle", className)} aria-label="working">
      {[0, 150, 300].map((d) => (
        <span key={d} className="size-1.5 animate-dot rounded-full bg-current" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}
