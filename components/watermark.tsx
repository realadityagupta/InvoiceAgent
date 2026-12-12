import { OWNER, FIRST_YEAR } from "@/lib/owner";
import { BRAND } from "@/components/logo";

/**
 * Ownership watermarks. A small, always-visible corner mark on screen, and a large diagonal mark
 * that only appears when a page is printed or saved as PDF. Neither blocks clicks.
 */
export function Watermark() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed right-3 bottom-3 z-30 rounded-full border border-slate-200/70 bg-white/70 px-2.5 py-1 text-[10px] font-medium tracking-wide text-slate-400 backdrop-blur select-none print:hidden"
      >
        © {FIRST_YEAR} {OWNER}
      </div>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-50 hidden items-center justify-center select-none print:flex"
      >
        <span className="-rotate-30 text-6xl font-bold whitespace-nowrap text-slate-900/10">
          {BRAND} · © {OWNER}
        </span>
      </div>
    </>
  );
}
