"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/lib/db";
import { seedDatabase } from "@/lib/db/seed";
import { DEMO_LIMITS as L } from "@/lib/config";
import { HOUR, clientIp, takeToken } from "@/lib/rate-limit";
import { getSessionId } from "@/lib/session";

/** Resets the shared demo data (all visitors share one dataset). */
export async function resetDemo(): Promise<{ error: string } | void> {
  const limited = await takeToken("reset", [
    { key: "global", max: 1, windowMs: L.resetCooldownMs, message: "Someone just reset the demo. Try again in a few seconds." },
    { key: `s:${await getSessionId()}`, max: L.resetsPerHour, windowMs: HOUR, message: "You've reset the demo a lot. Try again in an hour." },
    { key: `ip:${await clientIp()}`, max: L.resetsPerHour, windowMs: HOUR, message: "Too many resets from your network. Try again in an hour." },
  ]);
  if (limited) return { error: limited };
  await seedDatabase(db);
  revalidatePath("/", "layout");
}

/** Creates an invoice from pasted text. The text is stored as untrusted data; the agent extracts it. */
export async function createInvoiceFromText(_: unknown, form: FormData) {
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 40) return { error: "Paste the full invoice text (at least 40 characters)." };
  if (text.length > 8000) return { error: "Invoice text is too long (max 8,000 characters)." };
  const limited = await takeToken("paste", [
    { key: `s:${await getSessionId()}`, max: L.pastesPerHour, windowMs: HOUR, message: `You can paste up to ${L.pastesPerHour} bills an hour.` },
    { key: `ip:${await clientIp()}`, max: L.pastesPerHour, windowMs: HOUR, message: `You can paste up to ${L.pastesPerHour} bills an hour.` },
    { key: "global", max: L.pastesPerHourGlobal, windowMs: HOUR, message: "Lots of bills were pasted in the last hour. Please try again later." },
  ]);
  if (limited) return { error: limited };
  const firstLine = text.split("\n").find((l) => /invoice|inv/i.test(l)) ?? "Pasted invoice";
  const [row] = await db
    .insert(s.invoices)
    .values({ label: `Pasted: ${firstLine.slice(0, 60)}`, rawText: text })
    .returning({ id: s.invoices.id });
  await db.insert(s.auditLog).values({ invoiceId: row.id, actor: "human", action: "invoice_pasted" });
  redirect(`/invoices/${row.id}`);
}
