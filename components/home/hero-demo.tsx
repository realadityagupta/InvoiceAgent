"use client";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Robot, TypingDots } from "@/components/robot";
import { StageTrack } from "@/components/inbox/stage-track";
import { Stamp } from "@/components/stamp";

// A looping, made-up example: one bad bill, then one good bill.
const BILLS = [
  {
    from: "Acme Steel", total: "$5,810.20", ok: false,
    lines: [["Steel I-beam", "10 × $441", "$420 agreed"], ["Steel plate", "8 × $85", null], ["Bolt box", "6 × $32", null]],
    verdict: "Don't pay", reason: "Charged 5% too much", say: "Wait! The I-beams cost more than we agreed.",
  },
  {
    from: "Brightline", total: "$2,223.10", ok: true,
    lines: [["A4 paper", "40 × $6.50", null], ["Office chair", "8 × $189", null], ["Toner", "4 × $74", null]],
    verdict: "OK to pay", reason: "Waiting for your approval", say: "Everything matches. Can I pay it?",
  },
] as const;

const SAY = ["Reading the bill", "Finding our order", "Comparing every line", "Deciding"];
const TICK_MS = 1400;
const STEPS = 6; // 0-3 stages, 4-5 show the verdict

export function HeroDemo() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), TICK_MS);
    return () => clearInterval(t);
  }, []);

  const bill = BILLS[Math.floor(tick / STEPS) % BILLS.length];
  const step = tick % STEPS;
  const done = step >= 4;
  const comparing = step >= 2;

  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-blue-100 via-sky-50 to-emerald-100 blur-xl" aria-hidden />

      <div className="space-y-4 rounded-3xl border bg-white/90 p-5 shadow-xl">
        <Robot mood={done ? (bill.ok ? "waiting" : "worried") : "thinking"} size="sm">
          <p className="text-sm font-medium" key={tick} >
            {done ? bill.say : <>{SAY[step]} <TypingDots className="text-blue-600" /></>}
          </p>
        </Robot>

        {/* The bill, with a scanning beam while it's being read */}
        <div key={bill.from} className="relative overflow-hidden rounded-xl bg-[#faf8ee] p-4 text-neutral-900 shadow-inner animate-rise">
          {step === 0 && <span className="absolute inset-x-0 h-8 animate-scan bg-gradient-to-b from-transparent via-blue-400/30 to-transparent" aria-hidden />}
          <div className="flex items-end justify-between">
            <p className="text-3xl font-black tracking-tighter">Invoice</p>
            <p className="text-right text-xs">from <b>{bill.from}</b></p>
          </div>
          <ul className="mt-3 space-y-1.5 border-t border-neutral-300 pt-2 text-xs">
            {bill.lines.map(([name, qty, issue], i) => {
              const bad = comparing && issue;
              return (
                <li key={name} className={cn("flex items-center gap-2 rounded px-1 py-0.5 transition-colors duration-500", bad && "bg-red-100")}>
                  <span className="flex-1">{name}</span>
                  <span className="tabular-nums text-neutral-600">{qty}</span>
                  <span className="flex w-4 justify-center">
                    {comparing && (bad
                      ? <X className="size-3.5 text-red-600 animate-pop" strokeWidth={3} />
                      : <Check className="size-3.5 text-emerald-600 animate-pop" strokeWidth={3} style={{ animationDelay: `${i * 120}ms` }} />)}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 border-t border-neutral-300 pt-2 text-right text-sm font-bold tabular-nums">Total {bill.total}</p>

          {done && (
            <div className="absolute inset-x-0 bottom-6 top-14 flex items-center justify-center">
              <Stamp tone={bill.ok ? "green" : "red"} note={bill.reason} className="animate-stamp">
                {bill.verdict}
              </Stamp>
            </div>
          )}
        </div>

        <StageTrack active={done ? -1 : step} done={done ? 4 : step} end={done ? (bill.ok ? "wait" : "bad") : null} />
      </div>
    </div>
  );
}
