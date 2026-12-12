import { auth } from "@/lib/auth/server";
import { authLimitError } from "@/lib/rate-limit";

const handlers = auth.handler();

export const GET = handlers.GET;

/** Same attempt limits as the sign-in form, so calling the auth API directly can't skip them. */
export async function POST(req: Request, ctx: Parameters<typeof handlers.POST>[1]) {
  const path = new URL(req.url).pathname;
  const kind = path.endsWith("/sign-in/email") ? "sign-in" : path.endsWith("/sign-up/email") ? "sign-up" : null;
  if (kind) {
    const body = (await req.clone().json().catch(() => null)) as { email?: unknown } | null;
    const limited = await authLimitError(kind, typeof body?.email === "string" ? body.email : "");
    if (limited) return Response.json({ message: limited, code: "TOO_MANY_REQUESTS" }, { status: 429 });
  }
  return handlers.POST(req, ctx);
}
