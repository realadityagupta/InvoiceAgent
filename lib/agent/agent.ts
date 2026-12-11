import { createHash } from "node:crypto";
import { ToolLoopAgent, tool, stepCountIs, hasToolCall } from "ai";
import { AGENT_CONFIG } from "../config";
import { reasoningModel, providerOptions } from "./models";
import { SYSTEM_PROMPT } from "./prompt";
import { DecisionSchema } from "./decision";
import type { InvoiceTools } from "./mcp-client";

// Approvals are HMAC-signed by the server, so a client cannot forge an "approved" response.
// Derived from MCP_SECRET to avoid yet another env var; the prefix keeps the two keys distinct.
const approvalSecret = () => createHash("sha256").update(`tool-approval:${process.env.MCP_SECRET}`).digest("hex");

// The agent's structured final answer. A tool (not `output: Output.object`) because Gemini applies
// a response schema to every step, which stopped the model from calling tools after step 1.
// Business tools live on the MCP server; this one only ends the loop and has no side effects.
export const submitDecision = tool({
  description: "Submit the final decision for this invoice. Call exactly once, as the last step.",
  inputSchema: DecisionSchema,
  execute: async (decision) => decision,
});

export function createInvoiceAgent(tools: InvoiceTools) {
  return new ToolLoopAgent({
    model: reasoningModel(),
    instructions: SYSTEM_PROMPT,
    tools: { ...tools, submit_decision: submitDecision },
    toolChoice: "required", // every step is a tool call, so the run always ends with submit_decision
    stopWhen: [stepCountIs(AGENT_CONFIG.maxSteps), hasToolCall("submit_decision")],
    toolApproval: { approve_payment: "user-approval" },
    experimental_toolApprovalSecret: approvalSecret(),
    maxRetries: 2,
    timeout: { stepMs: AGENT_CONFIG.stepTimeoutMs },
    providerOptions,
    telemetry: { functionId: "invoice-agent" },
  });
}
