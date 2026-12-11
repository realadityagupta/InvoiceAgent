// Registers every tool on an MCP server. The tool list is defined once (schemas.ts +
// handlers.ts) and only ever reaches the agent through MCP.
import type { McpServer } from "@modelcontextprotocol/server";
import { AGENT_CONFIG } from "../config";
import { toolSchemas, type ToolName } from "./schemas";
import { handlers } from "./handlers";
import { ToolError, runTool } from "./wrap";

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
          // An error result goes back to the model, which can explain or try another path. It is also
          // saved in the run and shown to visitors, so only our own ToolError wording passes through;
          // anything unexpected (database, validation) is logged in full and reported generically.
          if (!(e instanceof ToolError)) console.error(`tool ${name} crashed`, e);
          const text = e instanceof ToolError ? e.message : "an internal error occurred";
          return { isError: true, content: [{ type: "text" as const, text: `${name} failed: ${text}` }] };
        }
      },
    );
  }
}
