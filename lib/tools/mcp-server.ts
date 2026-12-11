// Registers every tool on an MCP server. The tool list is defined once (schemas.ts +
// handlers.ts) and only ever reaches the agent through MCP.
import type { McpServer } from "@modelcontextprotocol/server";
import { AGENT_CONFIG } from "../config";
import { toolSchemas, type ToolName } from "./schemas";
import { handlers } from "./handlers";
import { runTool } from "./wrap";

export function registerInvoiceTools(server: McpServer) {
  for (const name of Object.keys(toolSchemas) as ToolName[]) {
    const def = toolSchemas[name];
    const handler = handlers[name] as (input: unknown) => Promise<Record<string, unknown>>;
    const timeout = name === "extract_invoice" ? AGENT_CONFIG.extractTimeoutMs : AGENT_CONFIG.toolTimeoutMs;

    server.registerTool(
      name,
      { title: name, description: def.description, inputSchema: def.input, outputSchema: def.output },
      async (input: unknown) => {
        try {
          // Validate our own output too: a bug here should surface as a tool error, not bad data.
          const output = def.output.parse(await runTool(() => handler(input), timeout));
          return { content: [{ type: "text" as const, text: JSON.stringify(output) }], structuredContent: output };
        } catch (e) {
          // An error result goes back to the model, which can explain or try another path.
          return { isError: true, content: [{ type: "text" as const, text: `${name} failed: ${(e as Error).message}` }] };
        }
      },
    );
  }
}
