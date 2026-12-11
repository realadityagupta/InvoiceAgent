import { createMcpHandler } from "mcp-handler";
import { registerInvoiceTools } from "@/lib/tools/mcp-server";

export const maxDuration = 60;

const mcp = createMcpHandler(registerInvoiceTools, {
  serverInfo: { name: "invoice-tools", version: "1.0.0" },
});

// The MCP endpoint is only for our own agent. Without this check anyone could call
// approve_payment directly and skip the human approval step.
async function handler(req: Request) {
  const secret = process.env.MCP_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return mcp(req);
}

export { handler as GET, handler as POST };
