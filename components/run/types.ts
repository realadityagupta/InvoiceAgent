import type { Decision } from "@/lib/agent/decision";
import type { ToolOutput } from "@/lib/tools/schemas";

// Loose view of an AI SDK UI tool part; enough for rendering.
export type ToolPart = {
  type: `tool-${string}`;
  toolCallId: string;
  state: "input-streaming" | "input-available" | "approval-requested" | "approval-responded" | "output-available" | "output-error" | "output-denied";
  input?: Record<string, unknown>;
  output?: unknown;
  errorText?: string;
  approval?: { id: string; approved?: boolean; reason?: string; isAutomatic?: boolean };
};

export type RunInfo = { status: string; decision: Decision | null; error: string | null; traceId: string | null };
export type MatchResult = ToolOutput<"three_way_match">;

export const isToolPart = (p: { type: string }): p is ToolPart => p.type.startsWith("tool-");
export const toolName = (p: ToolPart) => p.type.slice(5);

/** MCP tool errors arrive as an output envelope with isError=true. */
export function toolError(p: ToolPart): string | null {
  if (p.state === "output-error") return p.errorText ?? "Tool failed";
  const o = p.output as { isError?: boolean; content?: { text?: string }[] } | undefined;
  if (o?.isError) return o.content?.map((c) => c.text).join(" ") ?? "Tool failed";
  return null;
}
