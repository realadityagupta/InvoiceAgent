// The agent reaches its tools only through MCP. Passing explicit schemas means tool
// inputs and outputs are validated on the client side too, not just by the server.
import { createMCPClient } from "@ai-sdk/mcp";
import { toolSchemas, type ToolName } from "../tools/schemas";

const schemas = Object.fromEntries(
  (Object.keys(toolSchemas) as ToolName[]).map((n) => [n, { inputSchema: toolSchemas[n].input, outputSchema: toolSchemas[n].output }]),
) as { [N in ToolName]: { inputSchema: (typeof toolSchemas)[N]["input"]; outputSchema: (typeof toolSchemas)[N]["output"] } };

export async function connectInvoiceTools(origin: string) {
  const client = await createMCPClient({
    transport: {
      type: "http",
      url: `${process.env.APP_URL || origin}/api/mcp`,
      headers: { authorization: `Bearer ${process.env.MCP_SECRET}` },
    },
  });
  const tools = await client.tools({ schemas });
  return { client, tools };
}

export type InvoiceTools = Awaited<ReturnType<typeof connectInvoiceTools>>["tools"];
