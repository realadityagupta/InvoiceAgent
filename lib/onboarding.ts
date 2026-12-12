// First visit of a brand-new account: give it 3 demo bills to try, once.
import { db } from "@/lib/db";
import { isBrandNew, seedStarter } from "@/lib/db/seed";

export async function ensureStarterDemos(userId: string) {
  try {
    if (await isBrandNew(db, userId)) await seedStarter(db, userId);
  } catch (e) {
    console.error("starter demos failed", e); // never block the page over demo data
  }
}
