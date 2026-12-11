import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  const { db } = await import("../lib/db");
  const { seedDatabase } = await import("../lib/db/seed");
  await seedDatabase(db);
  console.log("Seeded demo data.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
