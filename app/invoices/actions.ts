"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/lib/db";
import { seedDatabase } from "@/lib/db/seed";
import { DEMO_LIMITS as L } from "@/lib/config";
import { HOUR, clientIp, takeToken } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth/user";
import { reapStaleRuns } from "@/lib/queries";

/** Loads (or reloads) the sample data into the signed-in account only. */
export async function resetDemo(): Promise<{ error: string } | void> {
  const user = await requireUser();
  // Resetting deletes this account's runs, so a check still streaming would then write steps for a
  // run that no longer exists. Refuse instead (before using up a reset token). Dead "running" runs
  // are cleared first so a crashed check can't block resets forever.
  await reapStaleRuns();
  const running = await db.query.agentRuns.findFirst({
    columns: { id: true },
    where: and(eq(s.agentRuns.userId, user.id), eq(s.agentRuns.status, "running")),
  });
  if (running) return { error: "A bill is still being checked. Press Stop or wait for it to finish, then reset." };
  const limited = await takeToken("reset", [
    { key: `u:${user.id}`, max: 1, windowMs: L.resetCooldownMs, message: "You just reset your data. Try again in a few seconds." },
    { key: `u:${user.id}:h`, max: L.resetsPerHour, windowMs: HOUR, message: "You've reset the demo a lot. Try again in an hour." },
    { key: `ip:${await clientIp()}`, max: L.resetsPerHour, windowMs: HOUR, message: "Too many resets from your network. Try again in an hour." },
  ]);
  if (limited) return { error: limited };
  await seedDatabase(db, user.id);
  revalidatePath("/", "layout");
}

/** Creates an invoice from pasted text. The text is stored as untrusted data; the agent extracts it. */
export async function createInvoiceFromText(_: unknown, form: FormData) {
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 40) return { error: "Paste the full invoice text (at least 40 characters)." };
  if (text.length > 8000) return { error: "Invoice text is too long (max 8,000 characters)." };
  const user = await requireUser();
  const limited = await takeToken("paste", [
    { key: `u:${user.id}`, max: L.pastesPerHour, windowMs: HOUR, message: `You can paste up to ${L.pastesPerHour} bills an hour.` },
    { key: `ip:${await clientIp()}`, max: L.pastesPerHour, windowMs: HOUR, message: `You can paste up to ${L.pastesPerHour} bills an hour.` },
    { key: "global", max: L.pastesPerHourGlobal, windowMs: HOUR, message: "Lots of bills were pasted in the last hour. Please try again later." },
  ]);
  if (limited) return { error: limited };
  const firstLine = text.split("\n").find((l) => /invoice|inv/i.test(l)) ?? "Pasted invoice";
  const [row] = await db
    .insert(s.invoices)
    .values({ userId: user.id, label: `Pasted: ${firstLine.slice(0, 60)}`, rawText: text })
    .returning({ id: s.invoices.id });
  await db.insert(s.auditLog).values({ userId: user.id, invoiceId: row.id, actor: "human", action: "invoice_pasted" });
  redirect(`/invoices/${row.id}`);
}
