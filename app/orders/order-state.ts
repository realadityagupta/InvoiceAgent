import { Clock3, PackageCheck, Truck } from "lucide-react";
import type { DeliveryState } from "@/lib/orders/queries";

export const STATE: Record<DeliveryState, { label: string; Icon: React.ElementType; pill: string; bar: string }> = {
  waiting: { label: "Awaiting delivery", Icon: Clock3, pill: "bg-amber-50 text-amber-700", bar: "bg-amber-400" },
  partial: { label: "Partly delivered", Icon: Truck, pill: "bg-blue-50 text-blue-700", bar: "bg-blue-500" },
  received: { label: "Fully delivered", Icon: PackageCheck, pill: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
};

// Fixed locale and UTC so the server always prints the same calendar day it stored.
export const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
