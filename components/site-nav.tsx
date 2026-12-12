"use client";
import { createContext, Suspense, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, House, Receipt, ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { AccountAvatar } from "@/components/account-avatar";

const LINKS = [
  { href: "/", label: "Home", hint: "What is BillBot?", Icon: House, match: (p: string) => p === "/" },
  { href: "/orders", label: "Orders", hint: "What you ordered from suppliers", Icon: ClipboardList, match: (p: string) => p.startsWith("/orders") },
  { href: "/invoices", label: "Bills", hint: "Bills waiting to be checked", Icon: Receipt, match: (p: string) => p.startsWith("/invoices") },
  { href: "/audit", label: "History", hint: "Everything that happened", Icon: ScrollText, match: (p: string) => p.startsWith("/audit") },
];

/** True once the page is scrolled: the bar and everything in it switch to their compact size. */
const CompactContext = createContext(false);

/**
 * A floating bar: logo, a centred segmented switch whose highlight slides between pages, and the
 * account avatar. At the top of the page it is full width and roomy; once scrolled it shrinks
 * into a narrower glass pill.
 */
export function SiteNav({ account }: { account?: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    // Two thresholds (hysteresis): compact past 64px, expand again only above 16px. Between
    // them the bar keeps its current state, so small scroll changes near one line can't make
    // it flip back and forth. Reads are batched to one per frame.
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      setScrolled((was) => (was ? y > 16 : y > 64));
    };
    const on = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <CompactContext value={scrolled}>
    {/* Fixed height, so the page below never moves when the bar changes size (moving it would
        change scrollY and could flip the bar back). The bar itself animates inside this space. */}
    <header className="pointer-events-none sticky top-0 z-40 h-[5.25rem] px-3">
      {/* Only the bar itself takes clicks: the empty strip around the compact pill lets them through
          to the page content scrolled underneath. */}
      <div className={cn("transition-transform duration-300 ease-out", scrolled ? "translate-y-2" : "translate-y-4")}>
      <nav
        className={cn(
          "pointer-events-auto mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3 border transition-all duration-300 ease-out",
          scrolled
            ? "max-w-4xl rounded-full border-slate-200/80 bg-white/75 px-2 py-1.5 shadow-[0_8px_30px_rgb(15_23_42/0.10)] backdrop-blur-xl"
            : "max-w-6xl rounded-2xl border-transparent bg-transparent px-3 py-3",
        )}
      >
        <div className={cn("justify-self-start origin-left transition-transform duration-300 ease-out", scrolled ? "scale-[0.85]" : "scale-100")}>
          <Logo />
        </div>
        <div>
          {/* The URL is only known at request time; the fallback is the same links, none highlighted. */}
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </div>
        <div className="justify-self-end">{account}</div>
      </nav>
      </div>
    </header>
    </CompactContext>
  );
}

/** The avatar (signed in) or a Sign in button (signed out), sized to the bar's current state. */
export function AccountSlot({ user }: { user: { name: string; email: string } | null }) {
  const compact = use(CompactContext);
  if (user) return <AccountAvatar name={user.name} email={user.email} compact={compact} />;
  return (
    <Link
      href="/auth/sign-in"
      className={cn(
        "rounded-full bg-slate-900 font-medium text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-slate-700",
        compact ? "px-3.5 py-1.5 text-xs" : "px-4 py-2 text-sm",
      )}
    >
      Sign in
    </Link>
  );
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const active = path == null ? -1 : LINKS.findIndex((l) => l.match(path));
  const compact = use(CompactContext);

  // Slide the highlight under the current page's link.
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[active];
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    // Link widths change when labels hide on small screens and while the bar compacts on scroll:
    // follow the active link's size so the highlight stays under it during the animation.
    const el = refs.current[active];
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  return (
    <ul className={cn("relative flex items-center gap-0.5 border border-slate-200/70 bg-slate-100/70 p-1 transition-all duration-300", compact ? "rounded-full" : "rounded-xl")}>
      {pill && (
        <li
          aria-hidden
          className={cn("absolute inset-y-1 bg-white shadow-sm ring-1 ring-slate-900/5 transition-all duration-300 ease-out", compact ? "rounded-full" : "rounded-lg")}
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
                "relative flex items-center gap-1.5 font-medium transition-all duration-300",
                compact ? "rounded-full px-3 py-1 text-[13px]" : "rounded-lg px-3.5 py-1.5 text-sm",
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
