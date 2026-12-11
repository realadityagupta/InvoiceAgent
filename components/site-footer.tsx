import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Logo, BRAND } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3 lg:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-slate-600">
            A robot helper that checks supplier bills against what you ordered and what arrived, and never pays without asking you first.
          </p>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800">
            <ShieldCheck className="size-3.5" /> Demo only: no real money, made-up suppliers
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">Explore</p>
          <ul className="space-y-2 text-sm text-slate-600">
            <li><Link href="/" className="hover:text-slate-900">How it works</Link></li>
            <li><Link href="/invoices" className="hover:text-slate-900">Bills to check</Link></li>
            <li><Link href="/audit" className="hover:text-slate-900">History of every action</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold">Under the hood</p>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>AI agent with tools (MCP)</li>
            <li>Ordered vs. arrived vs. billed check</li>
            <li>Human approval for every payment</li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-slate-500">{BRAND} · A portfolio demo. Suppliers and amounts are fictional.</p>
      </div>
    </footer>
  );
}
