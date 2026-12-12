-- Data becomes per-account. The old shared demo rows have no owner, so they are cleared here;
-- each user loads their own copy with "Load sample data". rate_events is kept on purpose.
TRUNCATE audit_log, approvals, clarifications, agent_steps, agent_runs, invoice_lines, invoices, grn_lines, goods_receipts, po_lines, purchase_orders, vendors RESTART IDENTITY CASCADE;--> statement-breakpoint
ALTER TABLE "goods_receipts" DROP CONSTRAINT "goods_receipts_grn_number_unique";--> statement-breakpoint
ALTER TABLE "purchase_orders" DROP CONSTRAINT "purchase_orders_po_number_unique";--> statement-breakpoint
ALTER TABLE "vendors" DROP CONSTRAINT "vendors_name_unique";--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "goods_receipts" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "vendors" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "goods_receipts_user_number_uq" ON "goods_receipts" USING btree ("user_id","grn_number");--> statement-breakpoint
CREATE INDEX "invoices_user_idx" ON "invoices" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_orders_user_number_uq" ON "purchase_orders" USING btree ("user_id","po_number");--> statement-breakpoint
CREATE UNIQUE INDEX "vendors_user_name_uq" ON "vendors" USING btree ("user_id","name");