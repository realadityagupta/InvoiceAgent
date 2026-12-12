import { createMcpHandler } from "mcp-handler";
import { registerInvoiceTools } from "@/lib/tools/mcp-server";
import { withToolUser } from "@/lib/tools/context";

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
  // Trusted only because the secret above proves the caller is our own agent (/api/runs), which
  // sets it from the signed-in session. Every tool reads it to scope its queries to that account.
  const userId = req.headers.get("x-invoice-user");
  if (!userId) return new Response("Missing user", { status: 400 });
  return withToolUser(userId, () => mcp(req));
}

export { handler as GET, handler as POST };
