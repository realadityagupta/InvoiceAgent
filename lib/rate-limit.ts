import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema as s } from "./db";

type Kind = "run" | "paste" | "reset" | "upload" | "order" | "sign-in" | "sign-up" | "auth-api";
export type Limit = { key: string; max: number; windowMs: number; message: string };

/**
 * The caller's IP, used to key rate limits. Headers set by the hosting platform come first: on
 * Vercel, x-vercel-forwarded-for and x-real-ip are written by Vercel's edge, whereas the first
 * x-forwarded-for hop is whatever the client claimed, so anyone could rotate it to dodge limits.
 * The x-forwarded-for fallback is only for local development. Self-hosting behind another proxy:
 * make that proxy set x-real-ip (overwriting any client value), or read its trusted header here.
 */
export async function clientIp() {
  const h = await headers();
  const first = (v: string | null) => v?.split(",")[0]?.trim() || null;
  return first(h.get("x-vercel-forwarded-for")) || first(h.get("x-real-ip")) || first(h.get("x-forwarded-for")) || "unknown";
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

const MINUTE = 60 * 1000;

/**
 * Limits on password guessing and account spam. Applied to the sign-in form (server actions) and to
 * the public /api/auth endpoints, so neither path can be used to get around the other.
 */
export async function authLimitError(kind: "sign-in" | "sign-up", email: string): Promise<string | null> {
  const ip = await clientIp();
  const who = email.trim().toLowerCase().slice(0, 200);
  return kind === "sign-in"
    ? takeToken("sign-in", [
        // Strict limit per email *from one network*: a stranger guessing a victim's password only
        // locks themselves out, not the victim signing in from elsewhere.
        { key: `e:${who}:${ip}`, max: 8, windowMs: 15 * MINUTE, message: "Too many sign-in attempts for this email. Try again in 15 minutes." },
        // Looser ceiling per email from anywhere, against guessing spread across many networks.
        { key: `e:${who}`, max: 50, windowMs: HOUR, message: "Too many sign-in attempts for this email. Try again in an hour." },
        { key: `ip:${ip}`, max: 30, windowMs: 15 * MINUTE, message: "Too many sign-in attempts from your network. Try again in 15 minutes." },
      ])
    : takeToken("sign-up", [
        { key: `ip:${ip}`, max: 5, windowMs: HOUR, message: "Too many accounts created from your network. Try again in an hour." },
      ]);
}

/**
 * A general ceiling on every POST to the public /api/auth endpoints (password reset requests,
 * change password, verification emails, sign-out…), on top of the stricter sign-in/sign-up limits.
 * Stops anyone using those endpoints to spam emails or guess passwords where no specific limit applies.
 */
export async function authApiLimitError(): Promise<string | null> {
  return takeToken("auth-api", [
    { key: `ip:${await clientIp()}`, max: 60, windowMs: 15 * MINUTE, message: "Too many requests from your network. Try again in 15 minutes." },
  ]);
}
