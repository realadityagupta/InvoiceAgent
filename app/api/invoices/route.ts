import { connection } from "next/server";
import { getInbox } from "@/lib/queries";
import { getUser } from "@/lib/auth/user";

// Polled by the inbox so "Checking…" cards move without a page reload.
export async function GET() {
  await connection();
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  return Response.json(await getInbox(user.id));
}
