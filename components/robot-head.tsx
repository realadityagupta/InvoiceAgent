"use client";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";

// BillBot's face: a glossy white head with a black visor whose eyes follow the pointer.
// Motion runs in one requestAnimationFrame loop that writes SVG attributes directly
// (no React re-render per frame), eases toward its target so it never jerks, wanders
// when the pointer is idle, pauses while the tab is hidden, and stays still for
// prefers-reduced-motion.

export type HeadMood = "idle" | "thinking" | "happy" | "worried" | "waiting" | "sleepy";

const RIM: Record<HeadMood, [string, string]> = {
  idle: ["#958ce8", "#acd1fd"],
  thinking: ["#958ce8", "#6ea6f3"],
  happy: ["#34d399", "#acd1fd"],
  worried: ["#ef4444", "#f97316"],
  waiting: ["#f59e0b", "#958ce8"],
  sleepy: ["#dbdbe5", "#9d9db0"],
};

const EYE_X = 18; // max eye travel inside the visor (viewBox units)
const EYE_Y = 12;
const TURN_Y = 16; // max head turn, degrees ("full" tracking only)
const TURN_X = 10;
const TAU = 0.18; // s, easing time constant
const IDLE_AFTER = 2500; // ms without pointer movement before the eyes wander
const L = { x: 74, y: 104 }; // eye centres
const R = { x: 126, y: 104 };

export function RobotHead({
  mood = "idle",
  size = 64,
  track = "eyes",
  className,
}: {
  mood?: HeadMood;
  size?: number | string;
  /** full: eyes and head turn toward the pointer · eyes: only the eyes · none: still (blinks only) */
  track?: "full" | "eyes" | "none";
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const visorRef = useRef<SVGGElement>(null);
  const lidRefs = useRef<(SVGGElement | null)[]>([]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tiny = typeof size === "number" && size < 24; // icon-sized heads stay still
    if (reduced || tiny) return;

    let px = 0, py = 0, lastMove = -Infinity, hasPointer = false;
    let ex = 0, ey = 0; // eased eye offset, -1..1
    let raf = 0, last = 0, t = Math.random() * 10;
    let nextBlink = performance.now() + 1500 + Math.random() * 3000;

    const onMove = (e: PointerEvent) => {
      px = e.clientX; py = e.clientY; lastMove = performance.now(); hasPointer = true;
    };

    const loop = (now: number) => {
      const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
      last = now; t += dt;

      // Where should the eyes look? (-1..1 on each axis)
      let tx: number, ty: number;
      if (track !== "none" && hasPointer && now - lastMove < IDLE_AFTER) {
        const r = svg.getBoundingClientRect();
        const dx = px - (r.left + r.width / 2);
        const dy = py - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const reach = d / (d + Math.max(120, r.width)); // soft saturation: close = small move, far = edge
        tx = (dx / d) * reach * 1.6;
        ty = (dy / d) * reach * 1.6;
      } else {
        // Idle wander: slow figure-of-eight, with a glance now and then.
        tx = 0.55 * Math.sin(t * 0.7) + 0.25 * Math.sin(t * 1.9);
        ty = 0.35 * Math.sin(t * 0.9 + 1);
      }
      if (mood === "thinking") ty = Math.min(ty, -0.4); // looks up while it thinks
      tx = Math.max(-1, Math.min(1, tx));
      ty = Math.max(-1, Math.min(1, ty));

      const k = Math.min(1, dt / TAU);
      ex += (tx - ex) * k;
      ey += (ty - ey) * k;

      eyesRef.current?.setAttribute("transform", `translate(${(ex * EYE_X).toFixed(2)} ${(ey * EYE_Y).toFixed(2)})`);
      if (track === "full") {
        visorRef.current?.setAttribute("transform", `translate(${(ex * 7).toFixed(2)} ${(ey * 5).toFixed(2)})`);
        svg.style.transform = `perspective(700px) rotateY(${(ex * TURN_Y).toFixed(2)}deg) rotateX(${(-ey * TURN_X).toFixed(2)}deg)`;
      }

      // Blink: a quick squash every few seconds.
      let lid = 1;
      if (now > nextBlink) {
        const p = (now - nextBlink) / 160;
        lid = p < 1 ? Math.abs(1 - 2 * p) * 0.9 + 0.1 : 1;
        if (p >= 1) nextBlink = now + 2500 + Math.random() * 3500;
      }
      for (const [i, el] of lidRefs.current.entries()) {
        const c = i === 0 ? L : R;
        el?.setAttribute("transform", `translate(${c.x} ${c.y}) scale(1 ${lid.toFixed(3)})`);
      }

      raf = document.hidden ? 0 : requestAnimationFrame(loop);
    };

    const onVis = () => {
      if (!document.hidden && !raf) { last = 0; raf = requestAnimationFrame(loop); }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [track, mood, size]);

  const [rimA, rimB] = RIM[mood];

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 200 200"
      style={{ width: size, height: size }}
      className={cn("shrink-0 overflow-visible will-change-transform", className)}
      role="img"
      aria-label={`BillBot looking ${mood === "idle" ? "around" : mood}`}
    >
      <defs>
        <radialGradient id={`shell-${id}`} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#f1f3f7" />
          <stop offset="100%" stopColor="#dbdbe5" />
        </radialGradient>
        <linearGradient id={`rim-${id}`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0%" stopColor={rimA} />
          <stop offset="100%" stopColor={rimB} />
        </linearGradient>
        <radialGradient id={`visor-${id}`} cx="45%" cy="35%" r="80%">
          <stop offset="0%" stopColor="#2c2d3a" />
          <stop offset="100%" stopColor="#21222d" />
        </radialGradient>
        <filter id={`glow-${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* shell */}
      <circle cx="100" cy="100" r="92" fill={`url(#shell-${id})`} />
      <ellipse cx="72" cy="40" rx="30" ry="14" fill="#fff" opacity="0.8" transform="rotate(-20 72 40)" />

      <g ref={visorRef}>
        {/* glowing rim */}
        <rect x="24" y="56" width="152" height="98" rx="46" fill="none" stroke={`url(#rim-${id})`} strokeWidth="10" filter={`url(#glow-${id})`} opacity="0.7" className={mood === "thinking" ? "animate-pulse" : undefined} />
        <rect x="24" y="56" width="152" height="98" rx="46" fill={`url(#visor-${id})`} stroke={`url(#rim-${id})`} strokeWidth="6" />
        <path d="M44 72 Q70 62 104 64" stroke="#fff" strokeOpacity="0.12" strokeWidth="5" strokeLinecap="round" fill="none" />

        {/* eyes */}
        <g ref={eyesRef}>
          {[L, R].map((c, i) => (
            <g key={i} ref={(el) => { lidRefs.current[i] = el; }} transform={`translate(${c.x} ${c.y})`}>
              <Eye mood={mood} side={i === 0 ? "l" : "r"} />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

/** One eye drawn around (0,0); its shape is the mood. */
function Eye({ mood, side }: { mood: HeadMood; side: "l" | "r" }) {
  if (mood === "happy") {
    return <path d="M-14 6 Q0 -14 14 6" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" />;
  }
  if (mood === "sleepy") {
    return <path d="M-13 2 Q0 9 13 2" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />;
  }
  const eye = <ellipse rx="13" ry="20" fill="#fff" />;
  if (mood === "worried") {
    // inner corners drop: a dark lid slanting down toward the nose
    const lid = side === "l" ? "M-18 -26 L18 -26 L18 -2 Z" : "M-18 -26 L18 -26 L-18 -2 Z";
    return <>{eye}<path d={lid} fill="#0b0b12" /></>;
  }
  return eye;
}
