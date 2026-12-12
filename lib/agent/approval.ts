import type { UIMessage } from "ai";

/**
 * The browser may only answer the pending approval: yes or no, plus an optional reason.
 * Everything else comes from the stored message, so edited tool results or injected text are ignored.
 */
export function applyApproval(stored: UIMessage, incoming: unknown): UIMessage | null {
  const parts = (incoming as { parts?: unknown[] } | null)?.parts;
  if (!Array.isArray(parts)) return null;
  let answered = false;
  const next = stored.parts.map((p) => {
    const pending = p as { state?: string; approval?: { id: string } };
    if (pending.state !== "approval-requested" || !pending.approval) return p;
    const reply = parts.find((x) => (x as { approval?: { id?: string } })?.approval?.id === pending.approval!.id) as
      | { approval?: { approved?: unknown; reason?: unknown } }
      | undefined;
    if (typeof reply?.approval?.approved !== "boolean") return p;
    answered = true;
    const reason = typeof reply.approval.reason === "string" ? reply.approval.reason.slice(0, 500) : undefined;
    // Keep every stored field of the request (notably the SDK's signature, which proves the server asked
    // for this approval); only the yes/no and the reason come from the browser.
    return { ...p, state: "approval-responded", approval: { ...pending.approval, approved: reply.approval.approved, reason } } as typeof p;
  });
  return answered ? { ...stored, parts: next } : null;
}
