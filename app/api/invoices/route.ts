import { connection } from "next/server";
import { getInbox } from "@/lib/queries";

// Polled by the inbox so "Checking…" cards move without a page reload.
export async function GET() {
  await connection();
  return Response.json(await getInbox());
}
