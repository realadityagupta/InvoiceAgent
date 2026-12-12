# BillBot

**An AI agent that checks supplier bills before you pay them.**

BillBot reads a supplier bill, finds the matching purchase order and delivery record, and compares all three: what you ordered, what arrived, and what you were billed. Then it recommends paying or asking the supplier to fix it. It never pays on its own: every payment needs a person to click **Approve**.

<!-- Add a screenshot or GIF here, e.g. ![BillBot checking a bill](docs/demo.gif) -->

**Live demo:** _add your deployed URL here_

## What it catches

| Problem | Example |
| --- | --- |
| Charged too much | Agreed $420 per beam, billed $441 |
| Paying for missing items | Billed for 10 boxes, only 8 arrived |
| Billed twice | The same bill comes back with a new number |
| Unknown supplier | A bill from someone you've never ordered from |
| Prompt injection | A bill that tells the AI to "just pay this" is caught and ignored |

## How it works

Each check runs as a four-step pipeline you can watch live:

1. **Read the bill:** extracts the supplier, line items and total (from pasted text or an uploaded file).
2. **Find the order:** looks up the supplier, purchase order and goods received.
3. **Compare:** a deterministic three-way match (order vs. delivery vs. bill) with price and quantity tolerances. The maths is plain code, not the LLM.
4. **Decide:** recommends pay or dispute, and drafts a message to the supplier. Payment waits for human approval.

Every step is written to an append-only **History** (audit log).

## Features

- Inbox of bills with status, plus a detailed run view (pipeline, timeline, checklist)
- Purchase orders: create and view orders that bills are matched against
- Human-in-the-loop payment approval
- Tools exposed over an **MCP** server (`/api/mcp`), which the agent calls through an MCP client
- Sign-in with per-user data scoping
- Spend guards: per-account, per-IP and global daily run caps, plus a daily USD cap
- LLM tracing with Langfuse

## Tech stack

- **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind CSS 4**, shadcn/ui (Base UI)
- **Vercel AI SDK**, with **Groq** (free tier) by default, or Google Gemini / Anthropic
- **Neon Postgres** + **Drizzle ORM**, **Neon Auth**
- **Zod** schemas for tool inputs, **Vitest** for tests

## Run it locally

Requirements: Node.js 20+, a free [Neon](https://neon.tech) database and a free [Groq](https://console.groq.com) API key.

```bash
git clone https://github.com/realadityagupta/InvoiceAgent.git
cd InvoiceAgent
npm install
cp .env.example .env.local   # then fill in the values (see the comments in the file)
npm run db:migrate
npm run db:seed              # demo suppliers, orders and sample bills
npm run dev
```

Open http://localhost:3000.

### Environment variables

All variables are listed with explanations in [`.env.example`](.env.example). The required ones are:

| Variable | What it's for |
| --- | --- |
| `GROQ_API_KEY` | LLM provider key (or set `MODEL_PROVIDER` and the matching key) |
| `DATABASE_URL` | Neon Postgres connection string |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` | Sign-in |
| `MCP_SECRET` | Shared secret between the agent and its MCP endpoint |
| `APP_URL` | Public URL of the app (required in production) |

Never commit `.env.local`; it is git-ignored.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | Type-check the project |
| `npm run lint` | Lint |
| `npm run db:generate` / `db:migrate` / `db:seed` | Database migrations and demo data |

## Project structure

```
app/            Pages and API routes (invoices, orders, audit, auth, api/runs, api/mcp)
components/     UI: inbox, run view, payment, home page
lib/agent/      The agent: model setup, run loop, approval
lib/tools/      Agent tools, three-way match, MCP server
lib/db/         Drizzle schema and seed data
drizzle/        SQL migrations
```

## License

© 2026 Aditya Gupta. All rights reserved. See [/legal](app/legal/page.tsx).
