import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema as s } from "./db";

type Kind = "run" | "paste" | "reset";
export type Limit = { key: string; max: number; windowMs: number; message: string };

/** The caller's IP as the hosting proxy reports it (first x-forwarded-for hop). */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Checks every limit; if all pass, records one event per key and returns null.
 * Otherwise returns the first limit's message and records nothing.
 * Not perfectly race-free, which is fine for a demo's abuse guard.
 */
export async function takeToken(kind: Kind, limits: Limit[]): Promise<string | null> {
  const since = new Date(Date.now() - Math.max(...limits.map((l) => l.windowMs)));
  const rows = await db
    .select({ key: s.rateEvents.key, at: s.rateEvents.createdAt })
    .from(s.rateEvents)
    .where(and(eq(s.rateEvents.kind, kind), inArray(s.rateEvents.key, limits.map((l) => l.key)), gte(s.rateEvents.createdAt, since)));
  for (const l of limits) {
    const from = Date.now() - l.windowMs;
    if (rows.filter((r) => r.key === l.key && r.at.getTime() >= from).length >= l.max) return l.message;
  }
  await db.insert(s.rateEvents).values(limits.map((l) => ({ kind, key: l.key })));
  // Keep the table small: drop anything older than two days.
  await db.delete(s.rateEvents).where(sql`${s.rateEvents.createdAt} < now() - interval '2 days'`);
  return null;
}

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
