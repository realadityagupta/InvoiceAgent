// The agent reaches its tools only through MCP. Passing explicit schemas means tool
// inputs and outputs are validated on the client side too, not just by the server.
import { createMCPClient } from "@ai-sdk/mcp";
import { toolSchemas, type ToolName } from "../tools/schemas";

const schemas = Object.fromEntries(
  (Object.keys(toolSchemas) as ToolName[]).map((n) => [n, { inputSchema: toolSchemas[n].input, outputSchema: toolSchemas[n].output }]),
) as { [N in ToolName]: { inputSchema: (typeof toolSchemas)[N]["input"]; outputSchema: (typeof toolSchemas)[N]["output"] } };

/**
 * Where our own tool server lives. In production this must come from APP_URL: the request's
 * Host header is chosen by the caller, and the MCP secret is sent to this address.
 */
function mcpBase(origin: string) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("APP_URL is not set");
  return origin; // local development only
}

export async function connectInvoiceTools(origin: string, userId: string) {
  const client = await createMCPClient({
    transport: {
      type: "http",
      url: `${mcpBase(origin)}/api/mcp`,
      headers: { authorization: `Bearer ${process.env.MCP_SECRET}`, "x-invoice-user": userId },
    },
  });
  const tools = await client.tools({ schemas });
  return { client, tools };
}

export type InvoiceTools = Awaited<ReturnType<typeof connectInvoiceTools>>["tools"];
