"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Quietly keeps History fresh: every 3s while a check is running, every 20s otherwise. */
export function LiveRefresh({ busy }: { busy: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), busy ? 3000 : 20000);
    return () => clearInterval(t);
  }, [busy, router]);
  return null;
}
