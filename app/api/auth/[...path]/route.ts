import { auth } from "@/lib/auth/server";
import { authApiLimitError, authLimitError } from "@/lib/rate-limit";

const handlers = auth.handler();

export const GET = handlers.GET;

const tooMany = (message: string) => Response.json({ message, code: "TOO_MANY_REQUESTS" }, { status: 429 });

/**
 * Every POST gets a general per-network ceiling; sign-in and sign-up also get the same attempt
 * limits as the sign-in form, so calling the auth API directly can't skip them.
 */
export async function POST(req: Request, ctx: Parameters<typeof handlers.POST>[1]) {
  const general = await authApiLimitError();
  if (general) return tooMany(general);
  const path = new URL(req.url).pathname;
  const kind = path.endsWith("/sign-in/email") ? "sign-in" : path.endsWith("/sign-up/email") ? "sign-up" : null;
  if (!kind) return handlers.POST(req, ctx);

  // Read the body exactly once and hand Neon a fresh request built from it. Peeking with
  // req.clone() and then passing the original sometimes left its body "already read" (500s).
  const text = await req.text();
  let email = "";
  try {
    const parsed = JSON.parse(text) as { email?: unknown } | null;
    if (typeof parsed?.email === "string") email = parsed.email;
  } catch {
    // Not JSON: Neon's handler will reject it; the limit still counts the attempt.
  }
  const limited = await authLimitError(kind, email);
  if (limited) return tooMany(limited);
  return handlers.POST(new Request(req.url, { method: "POST", headers: req.headers, body: text, signal: req.signal }), ctx);
}
