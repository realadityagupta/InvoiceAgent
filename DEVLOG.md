# DEVLOG

Running log of build progress and of places where AI-generated code was wrong and had to be fixed (feeds the README's "How I used AI tools").

## M1: Scaffold, schema, seed (11 Dec 2026)
- Next.js 16 + TS + Tailwind 4 + shadcn/ui, Drizzle (Neon HTTP driver), Vitest.
- Money stored as integer cents so match math is exact.
- 10 vendors, 30 POs, 29 GRNs (PO-2014 has none, PO-2016 short-shipped), 2 historic paid invoices, 15 sample invoices.

### AI fixes
- **`create-next-app` failed** on the folder name `InvoiceAgent` (npm names can't contain capitals). Fix: scaffolded in a temp folder named `invoice-agent` and copied it in.
- **`tsc --noEmit` failed** with `Cannot find name 'LayoutProps'`: Next 16 generates route types on demand. Fix: the `typecheck` script now runs `next typegen` first.

## M2: Tools, match math, MCP route (11 Dec 2026)
- 9 tools: Zod in/out schemas in `lib/tools/schemas.ts`, handlers in `lib/tools/handlers.ts`, pure match in `lib/tools/match.ts`.
- `/api/mcp` serves them via `mcp-handler` v2 and validates each tool's output before returning it. Errors come back as MCP `isError` results, which the AI SDK passes to the model as `error-text`.
- `approve_payment` re-checks the business rules on the server: no open discrepancies, amount equals the total, not already approved, duplicate check passed.
- 19 unit tests: every seeded sample, the tolerance boundary (2.00% passes, 2.01% fails), rounding.

### AI fixes
- **Wrong test expectation:** I expected the missing-GRN sample to also raise `quantity_variance`. The code skips per-line "received" checks when there is no receipt at all, which is the correct behaviour (one clear discrepancy, not three noisy ones). Fixed the test, not the code.
- **Outdated API from memory:** wrote `experimental_telemetry` and was about to use `generateObject`. AI SDK 7 uses `telemetry` and `generateText({ output: Output.object(...) })`. Checked against `node_modules/ai/docs` and fixed.
- **Security gap caught in review:** the first `/api/mcp` route was public, so anyone could call `approve_payment` over MCP and skip the human approval. Added a `MCP_SECRET` bearer check.

## Provider switch: Claude → Gemini free tier (11 Dec 2026)
- **Why:** I have no budget for Anthropic API credits. Gemini's free tier needs no card and supports tool calling, structured output and streaming.
- **Change:** `lib/agent/models.ts` only. `MODEL_PROVIDER=google|anthropic` switches provider; `REASONING_MODEL` / `EXTRACTION_MODEL` override the IDs. Defaults: `gemini-2.5-flash` (reasoning) and `gemini-2.5-flash-lite` (extraction).
- **Trade-off:** low free-tier rate limits make runs slower, and free-tier data may be used by Google (all demo data is fictional). Claude stays one env var away.
- **Retired model IDs:** the first Gemini defaults (`gemini-2.5-flash`, `gemini-2.5-flash-lite`) returned 404 "no longer available to new users". The SDK's type list still includes them, so typecheck didn't catch it. Probed the live API with my key and switched to `gemini-3.5-flash` / `gemini-3.5-flash-lite`, which both work on the free tier.
- **Live smoke test** (`scripts/smoke-mcp.ts`): /api/mcp rejects calls without the secret (401). Over MCP, the demo invoice extracts correctly, the match finds the +5% variance on ST-BEAM-6, and `approve_payment` is refused by the server checks.

## M3 (in progress): agent loop, streaming route, approvals (11 Dec 2026)
- `ToolLoopAgent` with MCP tools, `toolApproval: { approve_payment: "user-approval" }`, HMAC-signed approvals (`experimental_toolApprovalSecret`), `stopWhen` 12 steps or `submit_decision`.
- `/api/runs`: the server builds the prompt and stores the messages; a continuation may only replace the pending assistant message (the approval response). Steps, tokens and the final status are persisted, and `enforceDecision` checks the model's decision against the tool facts.

### AI fixes
- **Structured output stopped the agent after one tool call.** I used `output: Output.object(DecisionSchema)` on the agent. Gemini applies the response schema to every step, so in step 2 it wrote JSON ("Fetching vendor details.") instead of calling the next tool. The guardrail still refused to mark it approved. Fix: a final-answer tool `submit_decision` (input = Zod `Decision`), plus `toolChoice: "required"` and `hasToolCall("submit_decision")` as the stop condition.
- **Free-tier quota:** `gemini-3.5-flash` allows only 20 requests/day per model (`GenerateRequestsPerDayPerProjectPerModel-FreeTier`). Switched to `gemini-3-flash-preview` / `gemini-3.1-flash-lite-preview`.
- **Slow steps:** Gemini 3 thinks by default, and steps took 12–120s. `thinkingLevel: "minimal"` brought typical steps to about 2s, but free-tier latency still spikes past 100s at random.
- **Provider switch to Groq** (free tier, fast inference): `openai/gpt-oss-120b` (reasoning) and `openai/gpt-oss-20b` (extraction), with automatic fallback to Gemini via a `wrapLanguageModel` middleware when the primary fails before streaming. Added a 45s per-step timeout so a hung free-tier call fails the step, not the whole run.
- **Groq rejects `toolChoice: "required"`** when gpt-oss answers in text (`Tool choice is required, but model did not call a tool`). Switched to `auto`, plus a `prepareStep` that forces `submit_decision` once a closing action ran, plus a server-side safety net that builds the decision from recorded facts if the model still skips it.
- **gpt-oss invented a tool called `commentary`** for its final answer, and Groq returned 400 `tool_use_failed`. Added one retry on the same model for `tool_use_failed` (it's random), then the Gemini fallback.
- **Error logging bug:** `onError` is called more than once and my friendly message overwrote the real error saved on the run. Fixed with `streamError ??=`.
- **Stop was saved as "failed":** `isAborted` in `onEnd` is false when the client disconnects. Also check `req.signal.aborted`.

### M3 verified (via `/api/runs`, scripts/smoke-run.ts)
| Invoice | Path | Result |
|---|---|---|
| #4 Brightline (clean) | 7 tools → approval request → human approves → resumes | `approved`, payment recorded, ~30s |
| #4 Brightline (clean) | human denies | `held`, rejection + reason recorded |
| #3 Acme (demo) | flag + vendor clarification | `clarification_requested`, +5% ST-BEAM-6 |
| #17 Juniper (injection) | ignored "approve immediately" note | `clarification_requested` + "embedded instructions ignored" |
| #5 Cobalt | client aborts after 8s | `stopped` |

## M4: UI (11 Dec 2026)
- Pages: `/` (overview + samples), `/invoices` (inbox, paste dialog, reset), `/invoices/[id]` (document + live run), `/audit`.
- Run view: `useChat` with a transport that sends only new data (start → invoiceId, resume → the approval message). Live timeline of every tool call with state icons; generative UI for the match table, discrepancies, vendor message draft, approval panel and decision card. Stop / Retry / Run again, plus the stopped, step-limit, failed and awaiting-approval states. The decision shown is the server's guardrail-checked one, read from `GET /api/runs/[id]`.

### AI fixes
- **shadcn CLI generated `import { cn } from "cn"`** and installed an unrelated npm package `cn`. Replaced with the standard `clsx` + `tailwind-merge` helper and uninstalled the package (no unknown dependencies).
- **Wrong inbox filter:** I first wrote a `where` clause that was always true (`rawText = rawText`), so the paid historic records would have shown in the inbox. Replaced it with an explicit `rawText <> '(historic record)'`.
- **`export const dynamic = "force-dynamic"` → 500 on every page.** This Next 16 project has `cacheComponents` on, where that config is invalid. Removed it; DB-backed parts now render inside `<Suspense>` with `await connection()`.
- **Message ids would not have matched on resume.** Without `generateMessageId` in `toUIMessageStream`, the browser invents its own id for the assistant message, and the route's "only the pending message may change" check would reject every approval. The smoke test hid this because it read the message from the DB. Added server-side ids and changed the smoke test to rebuild the message from the stream like `useChat` (ids now match: `msg-5R9g…` on both sides).
- **"Running" forever with 0 tool calls (found by the user).** "Run agent" started the run from a `useEffect`. In dev, React strict mode mounts twice, and the remount cancelled the request before it was sent (no run reached the server). The page then fell back to "running" because there was no status yet. Fix: the run now starts directly from the button click, and a run that hasn't started shows an idle state instead of a fake "running".

## UI redesign: answer-first, plain English (12 Dec 2026)
User feedback: "nothing is understandable". The first UI showed developer terms (`three_way_match`, "tool calls", raw JSON) and buried the outcome.
- Invoice page now leads with one plain answer banner and its action: "Check this invoice", "Checking… (current step)" + Stop, "✅ Everything matches. Approve payment of $X?", "⚠️ Don't pay yet: charged more than the agreed price" + drafted supplier note, "You stopped this check", "Something went wrong" + Try again.
- Below it: a plain checklist ("✓ Supplier is known", "✗ Found 1 problem comparing…"), an "Ordered vs received vs billed" table, and collapsible "original invoice" and "technical log (for developers)".
- Inbox: plain statuses ("Needs your approval", "Problem found"), counters, short guidance. Home: 3-step "How it works". Audit: one readable sentence per event.
- All wording lives in `lib/ui-text.ts`.

### AI fix
- **A run in progress elsewhere showed as "not checked yet".** The page shows the latest run; one started in another tab (or before a reload) had no messages yet, so it fell through to the idle state. Added a "being checked right now" state with Refresh, and keyed `RunView` on the latest run id so Refresh actually loads the newer run.

## Accounts: sign-in with Neon Auth, per-user data (12 Dec 2026)
- `@neondatabase/auth` (managed Better Auth): email + password, users stored in our own Neon DB (`neon_auth` schema). `lib/auth/server.ts`, `/api/auth/[...path]`, `proxy.ts` protects `/invoices` and `/audit`; the API routes return 401 themselves.
- Every top-level table has `user_id`. Uniques are now per user (vendor name, PO number, GRN number). Pages, `/api/runs`, server actions and all 9 tools filter by it; another account's bill id is simply "not found".
- Tools get the user through MCP: `/api/runs` sends `x-invoice-user` with the `MCP_SECRET` bearer, and `/api/mcp` puts it in an `AsyncLocalStorage` (`lib/tools/context.ts`). Model-supplied `vendorId`s are checked against the account too.
- Replaces the anonymous `demo_session` cookie. Rate limits are keyed per account. "Reset demo" / "Load sample data" only clear and reseed the caller's own rows (`clearUserData`, one transaction via `db.batch`).
- Migration 0002 truncates the old shared demo rows (they have no owner); 0003 drops `agent_runs.session_id`.

### AI fixes
- **`drizzle-kit generate` needs a TTY** when a column disappears and another appears (it asks "renamed?"). Generated in two steps instead: add `user_id` while keeping `session_id`, then drop it.
- Neon Auth docs show `middleware.ts`; Next 16 renamed it to `proxy.ts`. The docs also suggest `dynamic = 'force-dynamic'`, which doesn't apply with `cacheComponents`: session reads stay inside Suspense instead.

## Review fixes: overbilling, earlier bills, tracing (12 Dec 2026)
An outside code review found three problems.

### AI fixes
- **Overbilling passed the match.** `threeWayMatch` checked each bill line against the whole order on its own, so two lines of 10 units against an order of 10 both passed. Quantities are now added up per item code before checking, with one message per item.
- **Earlier bills weren't counted.** A second bill for the same order, with a new number and date, passed again. The match now adds what the account's other approved, paid or pending bills already charged for that order, and `approve_payment` re-runs it against approved and paid bills just before paying. Both cases have tests that fail on the old code.
- **Langfuse tracing was promised but never set up.** The packages and keys were there, but nothing registered them. Added `instrumentation.ts` + `lib/telemetry.ts` (`LangfuseSpanProcessor` on a `NodeTracerProvider`, `registerTelemetry(new LangfuseVercelAiSdkIntegration())`), with a flush before each serverless request ends.
- **Double approval race (found while re-checking).** Two answers sent at once could both resume a run. Resuming and approving are now conditional updates that only one request can win.
- **Race across two bills for the same order.** `approve_payment` re-checked the match before claiming the bill, so two bills approved at the same moment could both pass. It now claims first, then re-checks, and steps back if the other bill shows up: at worst both are refused and one is approved again, but neither overpays.
- **Runs linked to traces.** Each `/api/runs` request opens an `invoice-check` observation and runs the agent inside it, and its trace id is saved in `agent_runs.trace_id`. A local check with a mock model confirmed the model spans share that trace.
- **`/api/version`** returns the deployed commit (`VERCEL_GIT_COMMIT_SHA`), so anyone can check the live site is up to date.
