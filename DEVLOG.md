# DEVLOG

Running log of build progress and of places where AI-generated code was wrong and had to be fixed (feeds the README's "How I used AI tools").

## M1: Scaffold, schema, seed (11 Dec 2026)
- Next.js 16 + TS + Tailwind 4 + shadcn/ui, Drizzle (Neon HTTP driver), Vitest.
- Money stored as integer cents so match math is exact.
- 10 vendors, 30 POs, 29 GRNs (PO-2014 has none, PO-2016 short-shipped), 2 historic paid invoices, 15 sample invoices.

### AI fixes
- **`create-next-app` failed** on the folder name `InvoiceAgent` (npm names can't contain capitals). Fix: scaffolded in a temp folder named `invoice-agent` and copied it in.
- **`tsc --noEmit` failed** with `Cannot find name 'LayoutProps'`: Next 16 generates route types on demand. Fix: the `typecheck` script now runs `next typegen` first.
