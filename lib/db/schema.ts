import {
  pgTable, serial, text, integer, timestamp, jsonb, boolean, real, uniqueIndex, index,
} from "drizzle-orm/pg-core";

// Money is stored as integer cents so matching math never hits float rounding.
// Every top-level record carries user_id (the Neon Auth user): each account is its own workspace.
// Child rows (lines, steps, approvals, clarifications) are scoped through their parent.

export const vendors = pgTable(
  "vendors",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    taxId: text("tax_id").notNull(),
    email: text("email").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("vendors_user_name_uq").on(t.userId, t.name)],
);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    poNumber: text("po_number").notNull(),
    vendorId: integer("vendor_id").notNull().references(() => vendors.id),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("purchase_orders_user_number_uq").on(t.userId, t.poNumber)],
);

export const poLines = pgTable("po_lines", {
  id: serial("id").primaryKey(),
  poId: integer("po_id").notNull().references(() => purchaseOrders.id),
  sku: text("sku").notNull(),
  description: text("description").notNull(),
  qty: integer("qty").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
});

export const goodsReceipts = pgTable(
  "goods_receipts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    grnNumber: text("grn_number").notNull(),
    poId: integer("po_id").notNull().references(() => purchaseOrders.id),
    receivedAt: timestamp("received_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("goods_receipts_user_number_uq").on(t.userId, t.grnNumber)],
);

export const grnLines = pgTable("grn_lines", {
  id: serial("id").primaryKey(),
  grnId: integer("grn_id").notNull().references(() => goodsReceipts.id),
  sku: text("sku").notNull(),
  qtyReceived: integer("qty_received").notNull(),
});

// status: new | processing | awaiting_approval | approved | flagged | held | clarification_requested
export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    label: text("label").notNull(), // short human title shown in the inbox
    rawText: text("raw_text").notNull(), // untrusted: never treated as instructions
    vendorId: integer("vendor_id").references(() => vendors.id),
    invoiceNumber: text("invoice_number"),
    poNumber: text("po_number"),
    invoiceDate: text("invoice_date"),
    subtotalCents: integer("subtotal_cents"),
    taxCents: integer("tax_cents"),
    totalCents: integer("total_cents"),
    status: text("status").notNull().default("new"),
    matchResult: jsonb("match_result"), // last three_way_match output; approve_payment re-checks it
    containsInstructions: boolean("contains_instructions").notNull().default(false),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invoices_vendor_number_uq").on(t.vendorId, t.invoiceNumber),
    index("invoices_user_idx").on(t.userId),
  ],
);

export const invoiceLines = pgTable("invoice_lines", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  sku: text("sku").notNull(),
  description: text("description").notNull(),
  qty: integer("qty").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull(),
});

// status: running | awaiting_approval | completed | stopped | failed | step_limit
export const agentRuns = pgTable("agent_runs", {
  id: text("id").primaryKey(), // also used as the chat id on the client
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  userId: text("user_id").notNull(),
  status: text("status").notNull().default("running"),
  messages: jsonb("messages").notNull().default([]),
  decision: jsonb("decision"),
  traceId: text("trace_id"),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  costUsd: real("cost_usd").notNull().default(0),
  error: text("error"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const agentSteps = pgTable("agent_steps", {
  id: serial("id").primaryKey(),
  runId: text("run_id").notNull().references(() => agentRuns.id),
  stepNumber: integer("step_number").notNull(),
  toolName: text("tool_name"),
  input: jsonb("input"),
  output: jsonb("output"),
  latencyMs: integer("latency_ms"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const approvals = pgTable("approvals", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  runId: text("run_id").references(() => agentRuns.id),
  amountCents: integer("amount_cents").notNull(),
  decision: text("decision").notNull(), // approved | rejected
  reason: text("reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// One row per paid bill: what was paid, when and how. The money itself moves outside BillBot.
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
    amountCents: integer("amount_cents").notNull(),
    paidOn: text("paid_on").notNull(), // YYYY-MM-DD, the day the money left
    method: text("method").notNull(), // bank_transfer | upi | card | cheque | cash | other
    reference: text("reference").notNull().default(""),
    note: text("note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payments_invoice_uq").on(t.invoiceId)],
);

export const clarifications = pgTable("clarifications", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  vendorId: integer("vendor_id").references(() => vendors.id),
  message: text("message").notNull(),
  status: text("status").notNull().default("draft"), // never actually sent in v1
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  runId: text("run_id"),
  invoiceId: integer("invoice_id"),
  actor: text("actor").notNull(), // agent | human | system
  action: text("action").notNull(),
  details: jsonb("details"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Abuse limits (runs started, bills pasted, demo resets). Deliberately NOT cleared by a demo
// reset, otherwise pressing Reset would also reset everyone's limits.
export const rateEvents = pgTable(
  "rate_events",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // run | paste | reset
    key: text("key").notNull(), // "global", "s:<session>" or "ip:<address>"
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("rate_events_lookup").on(t.kind, t.key, t.createdAt)],
);
