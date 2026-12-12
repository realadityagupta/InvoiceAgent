import { describe, expect, it } from "vitest";
import { friendlyError } from "./friendly-error";

describe("friendlyError", () => {
  it.each([
    ["The AI service had a problem. Press Retry.", "The AI service had a hiccup", true],
    ["AI_InvalidToolApprovalSignatureError: missing signature", "Something went wrong", true],
    ["The checking tools didn't respond. Press Retry.", "BillBot's tools didn't answer", true],
    ["The agent stopped without submitting a decision. Press Retry.", "I didn't reach a final answer", true],
    ["The connection to the agent was interrupted.", "The connection dropped", true],
    ["This bill is already being checked", "Already being checked", false],
    [null, "Something went wrong", true],
  ])("%s → %s", (raw, title, retry) => {
    const f = friendlyError(raw);
    expect(f.title).toBe(title);
    expect(f.retry).toBe(retry);
    expect(f.message).not.toMatch(/Error:|AI_|stack|Press Retry/);
  });
  it("keeps limit messages, which are already written for people", () => {
    expect(friendlyError("You've used your 20 checks for today. Please come back tomorrow.").message).toContain("20 checks");
  });
});
