// Debug helper: prints the latest run, its logged tool steps and token usage.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

async function main() {
  const { db, schema } = await import("../lib/db");
  const { desc, eq } = await import("drizzle-orm");
  const [run] = await db.select().from(schema.agentRuns).orderBy(desc(schema.agentRuns.createdAt)).limit(1);
  if (!run) return console.log("no runs");
  console.log({ id: run.id, status: run.status, tokens: `${run.inputTokens}/${run.outputTokens}`, error: run.error, decision: run.decision });
  const steps = await db.select().from(schema.agentSteps).where(eq(schema.agentSteps.runId, run.id));
  for (const s of steps) console.log(`  step ${s.stepNumber} ${s.toolName} ${s.latencyMs}ms`);
}
main();
