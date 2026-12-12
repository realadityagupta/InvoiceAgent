// When does each of the 4 steps show as working, passed, a problem, or waiting for you?
// Rule: never show a green tick that might later turn red. A step only passes once the robot has
// moved on to a later step (or finished); a problem shows at once, since it can't be undone.
import { STAGES, TOOL_STAGE } from "@/lib/stages";
import type { CheckItem } from "./checklist";

export type StageState = "todo" | "active" | "ok" | "bad" | "wait" | "skip";
export type Outcome = "ok" | "bad" | "wait" | null;

// Tools that only run when the bill has a problem: seeing them means "don't pay".
const PROBLEM_TOOLS = new Set(["flag_invoice", "request_vendor_clarification"]);
const DECIDE = STAGES.length - 1;

export function stageStates(items: CheckItem[], running: boolean, outcome: Outcome): { state: StageState; lines: CheckItem[] }[] {
  const byStage = STAGES.map((s) => items.filter((i) => TOOL_STAGE[i.tool ?? ""] === s.key));
  let lastTouched = -1;
  byStage.forEach((l, i) => { if (l.length) lastTouched = i; });
  const finished = !running && outcome !== null;

  // Pass 1: what each step's own lines say.
  const states: StageState[] = byStage.map((lines, i) => {
    if (lines.some((l) => l.icon === "bad") || (i === DECIDE && lines.some((l) => PROBLEM_TOOLS.has(l.tool ?? "")))) return "bad";
    if (lines.some((l) => l.icon === "wait")) return "wait";
    if (lines.some((l) => l.icon === "busy")) return "active";
    if (!lines.length) return "todo";
    if (i === DECIDE) return running ? "active" : "todo"; // only the final answer decides this step
    const movedOn = i < lastTouched || finished;
    return movedOn || !running ? "ok" : "active"; // still in this step: more lookups may follow
  });

  // Pass 2: between tool calls the robot is thinking; light up where it is heading.
  if (running && !states.includes("active") && !states.includes("wait")) {
    const next = Math.min(lastTouched + 1, DECIDE);
    if (states[next] === "todo") states[next] = "active";
  }

  return states.map((state, i) => {
    if (i === DECIDE && outcome && !running) state = outcome; // the final answer
    if (state === "todo" && (i < lastTouched || finished)) state = "skip"; // never needed, not "passed"
    return { state, lines: byStage[i] };
  });
}
