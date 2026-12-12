"use client";
import { useTransition } from "react";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { ClipboardList, LogOut, Receipt, ScrollText } from "lucide-react";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/app/auth/actions";

const item =
  "flex cursor-default items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 outline-none select-none data-[highlighted]:bg-slate-100 data-[highlighted]:text-slate-900";

/** Round initials badge; opens a small menu with who is signed in and Sign out. */
export function AccountAvatar({ name, email, compact }: { name: string; email: string; compact?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Account: ${name || email}`}
        className={cn(
          "flex items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 font-semibold tracking-wide text-white shadow-sm ring-2 ring-white transition-all duration-300 outline-none hover:shadow-md hover:brightness-110 focus-visible:ring-blue-300 data-[popup-open]:ring-blue-200",
          compact ? "size-8 text-xs" : "size-10 text-sm",
        )}
      >
        {initials(name, email)}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={10} align="end" className="z-50">
          <Menu.Popup className="w-60 origin-[var(--transform-origin)] rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-[0_12px_40px_rgb(15_23_42/0.14)] backdrop-blur-xl transition-[transform,opacity] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <div className="flex items-center gap-3 px-2.5 py-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-semibold text-white">
                {initials(name, email)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{name || "Your account"}</span>
                <span className="block truncate text-xs text-slate-500">{email}</span>
              </span>
            </div>
            <div className="my-1 h-px bg-slate-100" />
            <Menu.Item className={item} render={<Link href="/orders" />}>
              <ClipboardList className="size-4 text-slate-400" /> My orders
            </Menu.Item>
            <Menu.Item className={item} render={<Link href="/invoices" />}>
              <Receipt className="size-4 text-slate-400" /> My bills
            </Menu.Item>
            <Menu.Item className={item} render={<Link href="/audit" />}>
              <ScrollText className="size-4 text-slate-400" /> History
            </Menu.Item>
            <div className="my-1 h-px bg-slate-100" />
            <Menu.Item
              className={cn(item, "text-red-600 data-[highlighted]:bg-red-50 data-[highlighted]:text-red-700")}
              disabled={pending}
              closeOnClick={false}
              onClick={() => start(() => signOutAction())}
            >
              <LogOut className="size-4" /> {pending ? "Signing out…" : "Sign out"}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
