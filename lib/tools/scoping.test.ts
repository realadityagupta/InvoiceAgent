// Every agent tool must only ever look at the signed-in account's records. Instead of a real
// database, the tools run against Drizzle's proxy driver, which records each SQL statement and
// returns no rows. Each tool then stops at its first lookup ("not found"), and we check that every
// statement touching an account-owned table filtered by that account's user_id.
import { beforeEach, describe, expect, it, vi } from "vitest";

const queries: { sql: string; params: unknown[] }[] = [];

vi.mock("../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  const schema = await import("../db/schema");
  const db = drizzle(
    async (sql, params) => {
      queries.push({ sql, params });
      return { rows: [] };
    },
    { schema },
  );
  return { db, schema };
});

const { handlers } = await import("./handlers");
const { withToolUser, toolUserId } = await import("./context");

const USER = "user-a-123";
const OWNED_TABLES = ["invoices", "vendors", "purchase_orders", "goods_receipts"];

const INPUTS: Record<keyof typeof handlers, unknown> = {
  extract_invoice: { invoiceId: 1 },
  get_vendor: { name: "Acme Steel Ltd" },
  get_purchase_order: { poNumber: "PO-2001" },
  get_goods_receipt: { poNumber: "PO-2001" },
  check_duplicate: { invoiceId: 1, vendorId: 1 },
  three_way_match: { invoiceId: 1, poNumber: "PO-2001" },
  flag_invoice: { invoiceId: 1, reasons: ["x"], discrepancies: [] },
  request_vendor_clarification: { invoiceId: 1, vendorId: 1, message: "Please correct the price." },
  approve_payment: { invoiceId: 1, amount: 10 },
};

beforeEach(() => {
  queries.length = 0;
});

describe("tool scoping", () => {
  it.each(Object.keys(INPUTS) as (keyof typeof handlers)[])("%s filters every lookup by the signed-in user", async (name) => {
    const run = handlers[name] as (input: unknown) => Promise<unknown>;
    await withToolUser(USER, () => run(INPUTS[name])).catch(() => {}); // "not found" is expected

    const owned = queries.filter((q) => OWNED_TABLES.some((t) => q.sql.includes(`from "${t}"`)));
    expect(owned.length, `${name} made no lookups`).toBeGreaterThan(0);
    for (const q of owned) {
      expect(q.sql, `${name}: ${q.sql}`).toMatch(/"user_id" = \$\d+/);
      expect(q.params).toContain(USER);
    }
  });

  it("refuses to run a tool with no user context", async () => {
    await expect(handlers.get_vendor({ name: "Acme Steel Ltd" })).rejects.toThrow("without a user context");
    expect(queries).toHaveLength(0);
  });
});

describe("tool user context", () => {
  it("keeps concurrent requests apart", async () => {
    const seen = await Promise.all(
      ["user-a", "user-b"].map((id) =>
        withToolUser(id, async () => {
          await new Promise((r) => setTimeout(r, id === "user-a" ? 20 : 0));
          return toolUserId();
        }),
      ),
    );
    expect(seen).toEqual(["user-a", "user-b"]);
  });
});
