import { AGENT_CONFIG } from "../config";

export class ToolError extends Error {
  constructor(message: string, readonly transient = false) {
    super(message);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new ToolError(`timed out after ${ms}ms`, true)), ms);
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

// Network/DB blips are worth one retry; validation or "not allowed" errors are not.
function isTransient(e: unknown) {
  if (e instanceof ToolError) return e.transient;
  const msg = String((e as Error)?.message ?? e);
  return /ECONNRESET|ETIMEDOUT|fetch failed|socket|503|timeout/i.test(msg);
}

/** Runs a tool with a timeout and one retry on transient failure. */
export async function runTool<T>(fn: () => Promise<T>, timeoutMs = AGENT_CONFIG.toolTimeoutMs): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= AGENT_CONFIG.toolRetries; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (e) {
      lastError = e;
      if (!isTransient(e)) break;
    }
  }
  throw lastError;
}
