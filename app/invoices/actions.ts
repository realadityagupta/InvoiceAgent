"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/lib/db";
import { seedDatabase } from "@/lib/db/seed";

/** Resets the shared demo data (all visitors share one dataset). */
export async function resetDemo() {
  await seedDatabase(db);
  revalidatePath("/", "layout");
}

/** Creates an invoice from pasted text. The text is stored as untrusted data; the agent extracts it. */
export async function createInvoiceFromText(_: unknown, form: FormData) {
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 40) return { error: "Paste the full invoice text (at least 40 characters)." };
  if (text.length > 8000) return { error: "Invoice text is too long (max 8,000 characters)." };
  const firstLine = text.split("\n").find((l) => /invoice|inv/i.test(l)) ?? "Pasted invoice";
  const [row] = await db
    .insert(s.invoices)
    .values({ label: `Pasted: ${firstLine.slice(0, 60)}`, rawText: text })
    .returning({ id: s.invoices.id });
  await db.insert(s.auditLog).values({ invoiceId: row.id, actor: "human", action: "invoice_pasted" });
  redirect(`/invoices/${row.id}`);
}
