import { getRun } from "@/lib/agent/runs";
import { getUser } from "@/lib/auth/user";

// The persisted outcome of a run: status and the guardrail-checked decision (not the model's raw output).
export async function GET(_: Request, ctx: RouteContext<"/api/runs/[id]">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const run = await getRun(id);
  if (!run || run.userId !== user.id) return Response.json({ error: "Run not found" }, { status: 404 });
  return Response.json({ status: run.status, decision: run.decision, error: run.error, traceId: run.traceId });
}
