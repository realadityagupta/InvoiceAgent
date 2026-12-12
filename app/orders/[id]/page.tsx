import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, PackageCheck, ReceiptText, Truck } from "lucide-react";
import { requireUser } from "@/lib/auth/user";
import { getOrder, type OrderDetail } from "@/lib/orders/queries";
import { PageSkeleton } from "@/components/page-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { parseLabel } from "@/lib/stages";
import { usd } from "@/lib/ui-text";
import { cn } from "@/lib/utils";
import { STATE, dateFmt } from "../order-state";
import { RecordDelivery } from "./record-delivery";

export default function OrderPage(props: PageProps<"/orders/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Order params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Order({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^\d{1,9}$/.test(id) || Number(id) < 1) notFound();
  const user = await requireUser(`/orders/${id}`);
  // Another account's order is simply "not found".
  const o = await getOrder(user.id, Number(id));
  if (!o) notFound();
  const st = STATE[o.state];
  const received = typeof sp.received === "string" ? sp.received.toUpperCase() : null;
  const justReceived = received ? o.deliveries.find((d) => d.grnNumber === received) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/orders" className="inline-flex items-center gap-1 text-sm text-slate-500 transition hover:text-slate-900">
          <ArrowLeft className="size-4" /> Orders
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">{o.poNumber}</h1>
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", st.pill)}>
                <st.Icon className="size-3.5" /> {st.label}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
              <Building2 className="size-4 text-slate-400" /> {o.vendorName}
              <span className="text-slate-300">·</span> ordered {dateFmt.format(o.createdAt)}
            </p>
          </div>
          <RecordDelivery
            key={o.deliveries.length /* a fresh form after each saved delivery */}
            poId={o.id}
            poNumber={o.poNumber}
            items={o.items}
            suggestedGrn={o.suggestedGrn}
            fullyDelivered={o.state === "received"}
          />
        </div>
      </div>

      {justReceived && (
        <p role="status" className="animate-rise flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            Delivery <b className="font-mono">{justReceived.grnNumber}</b> saved: {justReceived.units.toLocaleString("en-US")} units.{" "}
            {o.state === "received" ? "Everything on this order has now arrived." : "The rest is still marked as due."}
          </span>
        </p>
      )}

      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat label="Order total" value={usd(o.totalCents / 100)} note={`${o.items.length} ${o.items.length === 1 ? "item" : "items"}, ${o.orderedQty.toLocaleString("en-US")} units`} />
        <Stat label="Delivered" value={`${o.orderedQty ? Math.round((o.receivedQty / o.orderedQty) * 100) : 0}%`} note={`${o.receivedQty.toLocaleString("en-US")} of ${o.orderedQty.toLocaleString("en-US")} units`} />
        <Stat label="Still to arrive" value={usd(o.awaitingCents / 100)} note={o.awaitingCents ? "worth of goods not delivered yet" : "nothing left to come"} />
      </dl>

      <Items o={o} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Deliveries o={o} highlight={justReceived?.id} />
        <Bills o={o} />
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-xs text-slate-400">{note}</dd>
    </div>
  );
}

function Items({ o }: { o: OrderDetail }) {
  return (
    <section className="overflow-hidden rounded-3xl border bg-white">
      <h2 className="border-b px-5 py-3.5 font-semibold">Items</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="text-left text-[11px] tracking-wide text-slate-400 uppercase">
            <tr>
              <th className="px-5 py-2 font-medium">Item</th>
              <th className="px-3 py-2 text-right font-medium">Unit price</th>
              <th className="px-3 py-2 text-right font-medium">Ordered</th>
              <th className="w-48 px-3 py-2 font-medium">Delivered</th>
              <th className="px-5 py-2 text-right font-medium">Still due</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {o.items.map((i) => {
              const pct = Math.min(100, Math.round((i.received / i.qty) * 100));
              return (
                <tr key={i.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium">{i.description}</p>
                    <p className="font-mono text-xs text-slate-500">{i.sku}</p>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{usd(i.unitPriceCents / 100)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{i.qty.toLocaleString("en-US")}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={cn("h-full rounded-full", pct >= 100 ? "bg-emerald-500" : "bg-blue-500")} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-12 text-right text-xs tabular-nums text-slate-600">{i.received.toLocaleString("en-US")}</span>
                    </div>
                    {i.received > i.qty && <p className="mt-0.5 text-xs text-amber-700">{i.received - i.qty} more than ordered</p>}
                  </td>
                  <td className={cn("px-5 py-3 text-right font-medium tabular-nums", i.remaining ? "text-amber-700" : "text-emerald-700")}>
                    {i.remaining ? i.remaining.toLocaleString("en-US") : "✓"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Deliveries({ o, highlight }: { o: OrderDetail; highlight?: number }) {
  return (
    <section className="rounded-3xl border bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Truck className="size-4 text-slate-400" /> Deliveries</h2>
      {o.deliveries.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Nothing has been recorded as delivered yet. When the goods arrive, use <b>Record delivery</b>.</p>
      ) : (
        <ol className="mt-3 space-y-2.5">
          {o.deliveries.map((d) => (
            <li key={d.id} className={cn("rounded-2xl bg-slate-50 p-3.5", d.id === highlight && "ring-2 ring-emerald-400/60")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <PackageCheck className="size-4 text-emerald-600" />
                  <span className="font-mono text-sm font-semibold">{d.grnNumber}</span>
                </span>
                <span className="text-xs text-slate-500">{dateFmt.format(d.receivedAt)} · {d.units.toLocaleString("en-US")} units</span>
              </div>
              <ul className="mt-1.5 space-y-0.5 pl-6 text-xs text-slate-600">
                {d.lines.map((l) => (
                  <li key={l.sku} className="flex justify-between gap-2">
                    <span className="truncate">{l.description}</span>
                    <span className="shrink-0 tabular-nums">× {l.qty.toLocaleString("en-US")}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Bills({ o }: { o: OrderDetail }) {
  return (
    <section className="rounded-3xl border bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><ReceiptText className="size-4 text-slate-400" /> Bills for this order</h2>
      {o.bills.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No bill has named this order yet. When the supplier&apos;s bill arrives, <Link href="/invoices" className="font-medium text-blue-700 hover:underline">upload it on Bills</Link>.
          BillBot will check it against these items and deliveries.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {o.bills.map((b) => {
            const { number } = parseLabel(b.label);
            return (
              <li key={b.id}>
                <Link href={`/invoices/${b.id}`} className="group flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3.5 transition hover:bg-slate-100">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{b.invoiceNumber ?? number ?? `Bill #${b.id}`}</span>
                    <StatusBadge status={b.status} className="mt-1" />
                  </span>
                  <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                    {b.totalCents != null && usd(b.totalCents / 100)}
                    <ArrowRight className="size-4 text-slate-400 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
