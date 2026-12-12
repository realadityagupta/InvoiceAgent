"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/lib/db";
import { seedDatabase } from "@/lib/db/seed";
import { DEMO_LIMITS as L } from "@/lib/config";
import { HOUR, clientIp, takeToken } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth/user";
import { reapStaleRuns } from "@/lib/queries";
import { UPLOAD_LIMITS, uploadLabel } from "@/lib/upload/file";
import { UploadError, extractInvoiceText } from "@/lib/upload/extract";
import { PAY_METHODS, parsePaymentForm } from "@/lib/payments";
import { flushTraces } from "@/lib/telemetry";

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

/**
 * Creates an invoice from an uploaded PDF or photo. Only the extracted text is kept (the file is
 * never stored), and it is untrusted data exactly like a pasted bill: the agent extracts it.
 */
export async function uploadInvoice(_: unknown, form: FormData): Promise<{ error: string } | void> {
  const user = await requireUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF or a photo of the bill first." };
  if (file.size > UPLOAD_LIMITS.maxBytes) return { error: "The file is larger than 4 MB. Please upload a smaller file." };

  const limited = await takeToken("upload", [
    { key: `u:${user.id}`, max: L.uploadsPerHour, windowMs: HOUR, message: `You can upload up to ${L.uploadsPerHour} bills an hour.` },
    { key: `ip:${await clientIp()}`, max: L.uploadsPerHour, windowMs: HOUR, message: `You can upload up to ${L.uploadsPerHour} bills an hour.` },
    { key: "global", max: L.uploadsPerHourGlobal, windowMs: HOUR, message: "Lots of bills were uploaded in the last hour. Please try again later." },
  ]);
  if (limited) return { error: limited };

  let extracted: Awaited<ReturnType<typeof extractInvoiceText>>;
  after(flushTraces); // send the reading step's trace before the function is frozen
  try {
    extracted = await extractInvoiceText(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    console.error("invoice upload failed", e); // details stay in the server log
    return { error: "Something went wrong while reading this file. Please try again." };
  }

  const [row] = await db
    .insert(s.invoices)
    .values({ userId: user.id, label: uploadLabel(file.name), rawText: extracted.text })
    .returning({ id: s.invoices.id });
  await db.insert(s.auditLog).values({
    userId: user.id,
    invoiceId: row.id,
    actor: "human",
    action: "invoice_uploaded",
    details: { kind: extracted.kind, source: extracted.source, pages: extracted.pages },
  });
  redirect(`/invoices/${row.id}`);
}

/** Records that an approved bill was paid (outside BillBot). Bound to the bill id on its page. */
export async function markPaid(invoiceId: number, _: unknown, form: FormData): Promise<{ error: string } | void> {
  const user = await requireUser(`/invoices/${invoiceId}`);
  if (!Number.isInteger(invoiceId) || invoiceId < 1) return { error: "This bill was not found." };
  const parsed = parsePaymentForm(form);
  if ("error" in parsed) return parsed;
  const { payment } = parsed;

  const invoice = await db.query.invoices.findFirst({ where: and(eq(s.invoices.id, invoiceId), eq(s.invoices.userId, user.id)) });
  if (!invoice) return { error: "This bill was not found." };
  if (invoice.status === "paid") return { error: "This bill is already marked as paid." };
  if (invoice.status !== "approved" || invoice.totalCents == null) return { error: "Only approved bills can be marked as paid." };
  if (payment.paidOn < invoice.createdAt.toISOString().slice(0, 10)) return { error: "The payment date is before the bill arrived." };

  // Claim the bill in one step, so two clicks (or two tabs) can't record two payments.
  const claimed = await db
    .update(s.invoices)
    .set({ status: "paid" })
    .where(and(eq(s.invoices.id, invoiceId), eq(s.invoices.userId, user.id), eq(s.invoices.status, "approved")))
    .returning({ id: s.invoices.id });
  if (!claimed.length) return { error: "This bill changed in the meantime. Reload the page." };
  try {
    await db.insert(s.payments).values({ userId: user.id, invoiceId, amountCents: invoice.totalCents, ...payment });
  } catch (e) {
    await db.update(s.invoices).set({ status: "approved" }).where(eq(s.invoices.id, invoiceId)); // no transactions over HTTP: undo
    console.error("payment insert failed", e);
    return { error: "The payment couldn't be saved. Please try again." };
  }
  await db.insert(s.auditLog).values({
    userId: user.id,
    invoiceId,
    actor: "human",
    action: "payment_recorded",
    details: { amountCents: invoice.totalCents, paidOn: payment.paidOn, method: PAY_METHODS[payment.method].label },
  });
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
}
