// Which account a tool call works for. Set once per /api/mcp request from a header that only our
// own agent can send (the request also carries MCP_SECRET), and read by every tool handler so a
// tool can only ever see that account's vendors, orders, receipts and bills.
import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage<string>();

export const withToolUser = <T>(userId: string, fn: () => T) => store.run(userId, fn);

export function toolUserId(): string {
  const id = store.getStore();
  if (!id) throw new Error("tool called without a user context");
  return id;
}
