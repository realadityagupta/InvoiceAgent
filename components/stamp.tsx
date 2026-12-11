import { useId } from "react";
import { cn } from "@/lib/utils";

// A rubber ink stamp: thick double frame, heavy uppercase type, slightly tilted, with
// worn grainy ink. The texture is an SVG filter (fine noise punches speckled holes in the
// ink, a coarse noise wobbles the edges), so it stays crisp at any size and needs no image.

const TONE = {
  red: "text-red-700",
  green: "text-emerald-700",
} as const;

export function Stamp({
  tone,
  children,
  note,
  className,
}: {
  tone: keyof typeof TONE;
  /** The big word(s), e.g. "Don't pay". */
  children: React.ReactNode;
  /** Small line under it, e.g. the reason. */
  note?: React.ReactNode;
  className?: string;
}) {
  const id = `ink-${useId().replace(/:/g, "")}`;
  return (
    <span className={cn("pointer-events-none inline-block mix-blend-multiply", TONE[tone], className)}>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter id={id} x="-5%" y="-10%" width="110%" height="120%">
          {/* fine grain: speckled gaps where the ink didn't take */}
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.6 0 0 0 2.35" result="grainMask" />
          {/* coarse blotches: larger worn patches */}
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="2" result="blotch" />
          <feColorMatrix in="blotch" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3.2 0 0 0 2.9" result="blotchMask" />
          <feComposite in="grainMask" in2="blotchMask" operator="in" result="wear" />
          <feComposite in="SourceGraphic" in2="wear" operator="in" result="inked" />
          {/* uneven pressure: wobble the edges a little */}
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="4" result="warp" />
          <feDisplacementMap in="inked" in2="warp" scale="2.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <span
        className="block rounded-[6px] border-[5px] border-current p-[3px] opacity-95"
        style={{ filter: `url(#${id})` }}
      >
        <span className="block rounded-[3px] border-2 border-current px-4 py-1.5 text-center">
          <span className="block text-2xl font-black uppercase leading-none tracking-tight sm:text-3xl">{children}</span>
          {note && <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.18em]">{note}</span>}
        </span>
      </span>
    </span>
  );
}
