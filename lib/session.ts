import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

// Anonymous demo session: a random id in an httpOnly cookie. Used for ownership of runs
// and for per-session run limits. Not authentication.
export async function getSessionId() {
  const jar = await cookies();
  let id = jar.get("demo_session")?.value;
  if (!id) {
    id = randomUUID();
    jar.set("demo_session", id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30 });
  }
  return id;
}
