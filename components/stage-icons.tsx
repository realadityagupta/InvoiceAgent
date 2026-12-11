import { FileText, PackageSearch, Scale, Gavel, type LucideIcon } from "lucide-react";
import type { StageKey } from "@/lib/stages";

export const STAGE_ICON: Record<StageKey, LucideIcon> = { read: FileText, find: PackageSearch, compare: Scale, decide: Gavel };
