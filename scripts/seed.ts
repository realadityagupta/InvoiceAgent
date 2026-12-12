import { config } from "dotenv";
config({ path: ".env.local" });

// Loads the sample data into one account: npm run db:seed -- <user id>
// (the id is in the neon_auth."user" table; signed-in users can also press "Load sample data").
async function main() {
  const userId = process.argv[2];
  if (!userId) throw new Error("Usage: npm run db:seed -- <user id>");
  const { db } = await import("../lib/db");
  const { seedDatabase } = await import("../lib/db/seed");
  await seedDatabase(db, userId);
  console.log(`Seeded demo data for ${userId}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
