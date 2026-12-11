"use client";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Receipt, ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";

const LINKS = [
  { href: "/", label: "Home", hint: "What is BillBot?", Icon: House, match: (p: string) => p === "/" },
  { href: "/invoices", label: "Bills", hint: "Bills waiting to be checked", Icon: Receipt, match: (p: string) => p.startsWith("/invoices") },
  { href: "/audit", label: "History", hint: "Everything that happened", Icon: ScrollText, match: (p: string) => p.startsWith("/audit") },
];

/** A floating glass bar: logo, and a centred segmented switch whose highlight slides between pages. */
export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3">
      <nav
        className={cn(
          "mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border px-3 py-2 transition-all duration-300",
          scrolled
            ? "border-slate-200/80 bg-white/75 shadow-[0_8px_30px_rgb(15_23_42/0.08)] backdrop-blur-xl"
            : "border-transparent bg-transparent",
        )}
      >
        <Logo className="justify-self-start" />
        <div>
          {/* The URL is only known at request time; the fallback is the same links, none highlighted. */}
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const active = path == null ? -1 : LINKS.findIndex((l) => l.match(path));

  // Slide the highlight under the current page's link.
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[active];
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    // Labels hide on small screens, which changes the link widths.
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active]);

  return (
    <ul className="relative flex items-center gap-0.5 rounded-xl border border-slate-200/70 bg-slate-100/70 p-1">
      {pill && (
        <li
          aria-hidden
          className="absolute inset-y-1 rounded-lg bg-white shadow-sm ring-1 ring-slate-900/5 transition-all duration-300 ease-out"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {LINKS.map(({ href, label, hint, Icon }, i) => {
        const on = i === active;
        return (
          <li key={href}>
            <Link
              ref={(el) => { refs.current[i] = el; }}
              href={href}
              title={hint}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                on ? "text-slate-900" : "text-slate-500 hover:text-slate-900",
              )}
            >
              <Icon className={cn("size-4 shrink-0 transition-colors", on && "text-blue-600")} />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
