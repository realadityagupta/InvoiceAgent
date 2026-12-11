import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Suspense } from "react";
import { connection } from "next/server";
import { listInvoices } from "@/lib/queries";
import { PageSkeleton } from "@/components/page-skeleton";

const STEPS = [
  ["Extract", "A small model reads the invoice into validated fields."],
  ["Look up", "Vendor, purchase order and goods receipt from the ERP tables."],
  ["Check", "Duplicate check and a deterministic three-way match (price ±2%, exact quantity)."],
  ["Decide", "Flag, ask the vendor, or propose payment, which a human must approve."],
];

export default function Home() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

// Data is read per request (shared demo DB), so it renders inside Suspense.
async function HomeContent() {
  await connection();
  const invoices = await listInvoices();
  const demo = invoices.find((i) => i.label.includes("(demo)"));

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight">Clear supplier invoices with an agent that asks before it pays</h1>
        <p className="max-w-2xl text-slate-600">
          The agent matches each invoice against its purchase order and goods receipt, catches mismatches,
          and never approves a payment without a human click. Every step is logged.
        </p>
        <div className="flex gap-3">
          {demo && (
            <Link href={`/invoices/${demo.id}`} className={buttonVariants()}>Try the demo invoice</Link>
          )}
          <Link href="/invoices" className={buttonVariants({ variant: "outline" })}>Open the inbox</Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        {STEPS.map(([title, text], i) => (
          <Card key={title}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{i + 1}. {title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">{text}</CardContent>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Try a sample</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {invoices.filter((i) => i.isSample).map((i) => (
            <Link key={i.id} href={`/invoices/${i.id}`} className="rounded-md border bg-white px-3 py-2 text-sm hover:border-slate-400">
              {i.label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
