import { BadgeCheck, Ban, CircleCheck, CircleX, Clock, Hand, Loader, MessageSquareText, Pause, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/ui-text";

/** One icon per status, so a status can be read without reading. */
export const STATUS_ICON: Record<string, LucideIcon> = {
  new: Clock,
  processing: Loader,
  running: Loader,
  awaiting_approval: Hand,
  approved: CircleCheck,
  paid: BadgeCheck,
  completed: CircleCheck,
  flagged: TriangleExclamationPoint,
  clarification_requested: MessageSquareText,
  held: Pause,
  stopped: Ban,
  failed: CircleX,
  step_limit: CircleX,
};

export const TONE_SOFT: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-900",
  green: "bg-emerald-100 text-emerald-800",
  red: "bg-red-100 text-red-800",
  orange: "bg-orange-100 text-orange-900",
  purple: "bg-purple-100 text-purple-800",
};
