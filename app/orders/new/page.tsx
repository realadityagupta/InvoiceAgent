import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/user";
import { listVendors, nextPoNumber } from "@/lib/orders/queries";
import { PageSkeleton } from "@/components/page-skeleton";
import { OrderForm } from "./order-form";

export const metadata = { title: "New order" };

export default function NewOrderPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewOrder />
    </Suspense>
  );
}

async function NewOrder() {
  const user = await requireUser("/orders/new");
  const [vendors, suggested] = await Promise.all([listVendors(user.id), nextPoNumber(user.id)]);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/orders" className="inline-flex items-center gap-1 text-sm text-slate-500 transition hover:text-slate-900">
          <ArrowLeft className="size-4" /> Orders
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">New order</h1>
        <p className="text-sm text-slate-600">Write down what you ordered. When the bill comes, BillBot checks it against this.</p>
      </div>
      <OrderForm vendors={vendors} suggestedNumber={suggested} />
    </div>
  );
}
