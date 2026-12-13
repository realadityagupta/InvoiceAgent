"use client";
import { createContext, Suspense, use, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, House, Menu, Receipt, ScrollText, X } from "lucide-react";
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

const noSubscribe = () => () => {};

/**
 * The compact flag for parts of the bar that sit inside a Suspense boundary. Those hydrate later than
 * the bar itself; if the page was reloaded while scrolled, the bar is compact by then, but the server
 * HTML was rendered full size. So they render full size while hydrating (the server snapshot) to match
 * that HTML, then switch to the real size straight after.
 */
function useCompact() {
  const compact = use(CompactContext);
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  return compact && hydrated;
}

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
          "pointer-events-auto relative mx-auto grid grid-cols-[1fr_auto] items-center gap-3 border sm:grid-cols-[1fr_auto_1fr] transition-all duration-300 ease-out",
          scrolled
            ? "max-w-4xl rounded-full border-slate-200/80 bg-white/75 px-2 py-1.5 shadow-[0_8px_30px_rgb(15_23_42/0.10)] backdrop-blur-xl"
            : "max-w-6xl rounded-2xl border-transparent bg-transparent px-3 py-3",
        )}
      >
        <div className={cn("justify-self-start origin-left transition-transform duration-300 ease-out", scrolled ? "scale-[0.85]" : "scale-100")}>
          <Logo />
        </div>
        {/* Phones get a hamburger menu instead (see MobileMenu). */}
        <div className="hidden sm:block">
          {/* The URL is only known at request time; the fallback is the same links, none highlighted. */}
          <Suspense fallback={<NavLinks path={null} />}>
            <ActiveNavLinks />
          </Suspense>
        </div>
        <div className="flex items-center gap-2 justify-self-end">
          {account}
          <Suspense fallback={<MobileMenu path={null} />}>
            <ActiveMobileMenu />
          </Suspense>
        </div>
      </nav>
      </div>
    </header>
    </CompactContext>
  );
}

/** The avatar (signed in) or a Sign in button (signed out), sized to the bar's current state. */
export function AccountSlot({ user }: { user: { name: string; email: string } | null }) {
  const compact = useCompact();
  if (user) return <AccountAvatar name={user.name} email={user.email} compact={compact} />;
  return (
    <Link
      href="/auth/sign-in"
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full bg-slate-900 font-medium text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-slate-700",
        compact ? "px-3.5 py-1.5 text-xs" : "px-4 py-2 text-sm",
      )}
    >
      Sign in
    </Link>
  );
}

function ActiveMobileMenu() {
  return <MobileMenu path={usePathname()} />;
}

/** Below the sm breakpoint: a hamburger button that opens the page links as a dropdown under the bar. */
function MobileMenu({ path }: Readonly<{ path: string | null }>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const compact = useCompact();

  // Links close it on click; a tap outside the menu or Escape closes it too.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="contents sm:hidden">
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border border-slate-200/70 bg-slate-100/70 text-slate-700 transition-all duration-300 hover:bg-white",
          compact ? "size-8" : "size-9",
        )}
      >
        {open ? <X className="size-4" /> : <Menu className="size-4" />}
      </button>
      <ul
        id="mobile-nav"
        hidden={!open}
        className="absolute inset-x-0 top-full mt-2 animate-rise space-y-0.5 rounded-2xl border border-slate-200/80 bg-white/95 p-2 shadow-[0_8px_30px_rgb(15_23_42/0.12)] backdrop-blur-xl"
      >
        {LINKS.map(({ href, label, hint, Icon, match }) => {
          const on = path != null && match(path);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={() => setOpen(false)}
                aria-current={on ? "page" : undefined}
                className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 transition", on ? "bg-slate-100" : "hover:bg-slate-50")}
              >
                <Icon className={cn("size-5 shrink-0", on ? "text-blue-600" : "text-slate-500")} />
                <span>
                  <span className="block text-sm font-medium text-slate-900">{label}</span>
                  <span className="block text-xs text-slate-500">{hint}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const active = path == null ? -1 : LINKS.findIndex((l) => l.match(path));
  const compact = useCompact();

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
