import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, ClipboardList, PackageOpen, Plus, ReceiptText, Truck } from "lucide-react";
import { requireUser } from "@/lib/auth/user";
import { listOrders, type OrderRow } from "@/lib/orders/queries";
import { STATE, dateFmt } from "./order-state";
import { buttonVariants } from "@/components/ui/button";
import { PageSkeleton } from "@/components/page-skeleton";
import { usd } from "@/lib/ui-text";
import { ensureStarterDemos } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

export const metadata = { title: "Orders" };

export default function OrdersPage(props: PageProps<"/orders">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Orders searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser("/orders");
  await ensureStarterDemos(user.id);
  const [orders, sp] = await Promise.all([listOrders(user.id), searchParams]);
  const created = typeof sp.created === "string" ? sp.created.toUpperCase() : null;
  const justAdded = created ? orders.find((o) => o.poNumber === created) : undefined;

  const open = orders.filter((o) => o.state !== "received");
  const awaiting = orders.reduce((n, o) => n + o.awaitingCents, 0);
  const suppliers = new Set(orders.map((o) => o.vendorName)).size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Orders</h1>
          <p className="text-sm text-slate-600">What you ordered from suppliers. Every bill is checked against these.</p>
        </div>
        <Link href="/orders/new" className={buttonVariants()}>
          <Plus className="size-4" /> New order
        </Link>
      </div>

      {justAdded && (
        <p role="status" className="animate-rise flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            Order <b className="font-mono">{justAdded.poNumber}</b> for {justAdded.vendorName} was saved. When its bill arrives, BillBot will check it against this order.
          </span>
        </p>
      )}

      {orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed bg-white p-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <ClipboardList className="size-6" />
          </span>
          <p className="mt-3 text-lg font-semibold">No orders yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            An order is your record of what you agreed to buy: which items, how many and at what price. BillBot needs it to tell
            whether a supplier&apos;s bill is right.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/orders/new" className={buttonVariants()}><Plus className="size-4" /> Create your first order</Link>
            <Link href="/invoices" className={buttonVariants({ variant: "outline" })}>Or load sample data from Bills</Link>
          </div>
        </div>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <Stat Icon={PackageOpen} label="Open orders" value={String(open.length)} note={`of ${orders.length} in total`} />
            <Stat Icon={Truck} label="Still to arrive" value={usd(awaiting / 100)} note="worth of goods not delivered yet" />
            <Stat Icon={ClipboardList} label="Suppliers" value={String(suppliers)} note="with orders" />
          </dl>

          <ul className="space-y-2.5">
            {orders.map((o) => <OrderCard key={o.id} order={o} highlight={o.id === justAdded?.id} />)}
          </ul>
        </>
      )}
    </div>
  );
}

function Stat({ Icon, label, value, note }: { Icon: React.ElementType; label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Icon className="size-3.5" /> {label}</dt>
      <dd className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-slate-400">{note}</dd>
    </div>
  );
}

function OrderCard({ order: o, highlight }: { order: OrderRow; highlight: boolean }) {
  const st = STATE[o.state];
  const pct = o.orderedQty ? Math.round((o.receivedQty / o.orderedQty) * 100) : 0;
  return (
    <li>
    <Link
      href={`/orders/${o.id}`}
      className={cn(
        "group grid gap-4 rounded-2xl border bg-white p-4 transition hover:border-slate-300 hover:shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto_1rem] sm:items-center sm:p-5",
        highlight && "ring-2 ring-emerald-400/60",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold">{o.poNumber}</span>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", st.pill)}>
            <st.Icon className="size-3" /> {st.label}
          </span>
          {highlight && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">Just added</span>}
        </div>
        <p className="mt-1 truncate font-medium text-slate-800">{o.vendorName}</p>
        <p className="text-xs text-slate-500">
          {o.items} {o.items === 1 ? "item" : "items"} · ordered {dateFmt.format(o.createdAt)}
          {o.bills > 0 && (
            <span className="ml-1.5 inline-flex items-center gap-1 text-slate-600">
              · <ReceiptText className="size-3" /> {o.bills} {o.bills === 1 ? "bill" : "bills"} received
            </span>
          )}
        </p>
      </div>

      <div>
        <div className="flex justify-between text-xs text-slate-500">
          <span>Delivered</span>
          <span className="tabular-nums">{o.receivedQty.toLocaleString("en-US")} of {o.orderedQty.toLocaleString("en-US")} units</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% delivered`}>
          <div className={cn("h-full rounded-full", st.bar)} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="sm:text-right">
        <p className="text-lg font-semibold tabular-nums">{usd(o.totalCents / 100)}</p>
        <p className="text-xs text-slate-400">order total</p>
      </div>
      <ChevronRight className="hidden size-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500 sm:block" />
    </Link>
    </li>
  );
}
