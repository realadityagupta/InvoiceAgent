"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Time in the viewer's own timezone (the server only knows UTC), e.g. "7:01 PM". */
export function LocalTime({ iso, withDate }: { iso: string; withDate?: boolean }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(iso).toLocaleString(undefined, withDate ? { dateStyle: "medium", timeStyle: "short" } : { timeStyle: "short" }),
    () => iso.slice(11, 16) + " UTC",
  );
  return <time dateTime={iso} title={new Date(iso).toUTCString()}>{text}</time>;
}
