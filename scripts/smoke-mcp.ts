// Manual smoke test: connects to /api/mcp like the agent does and runs the demo invoice's tools.
// Usage: npm run dev (in another terminal), then: npx tsx scripts/smoke-mcp.ts
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

async function main() {
  const { createMCPClient } = await import("@ai-sdk/mcp");
  const client = await createMCPClient({
    transport: {
      type: "http",
      url: `${process.env.APP_URL}/api/mcp`,
      headers: { authorization: `Bearer ${process.env.MCP_SECRET}` },
    },
  });
  try {
    const tools = await client.tools();
    console.log("tools:", Object.keys(tools).join(", "));
    const call = async (name: string, args: Record<string, unknown>) => {
      const r = await client.callTool({ name, arguments: args });
      const out = r.isError ? r.content : (r.structuredContent ?? r.content);
      console.log(`\n${name}${r.isError ? " (ERROR)" : ""}:`, JSON.stringify(out).slice(0, 600));
      return out as Record<string, unknown>;
    };

    const inv = await call("extract_invoice", { invoiceId: 3 }); // Acme INV-1042, the demo invoice
    const v = await call("get_vendor", { name: inv.vendorName as string });
    await call("get_purchase_order", { poNumber: inv.poNumber as string });
    await call("get_goods_receipt", { poNumber: inv.poNumber as string });
    await call("check_duplicate", { invoiceId: 3, vendorId: (v.vendor as { id: number }).id });
    await call("three_way_match", { invoiceId: 3, poNumber: inv.poNumber as string });
    await call("approve_payment", { invoiceId: 3, amount: 1 }); // must be refused by server checks
  } finally {
    await client.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
