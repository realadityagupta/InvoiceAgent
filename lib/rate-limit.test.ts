import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake database and request headers, so the limiter's logic is tested without Postgres.
const state = vi.hoisted(() => ({
  rows: [] as { key: string; at: Date }[],
  inserted: [] as { kind: string; key: string }[],
  headers: new Map<string, string>(),
}));

vi.mock("./db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => state.rows }) }),
    insert: () => ({ values: async (v: { kind: string; key: string }[]) => { state.inserted.push(...v); } }),
    delete: () => ({ where: async () => {} }),
  },
  schema: { rateEvents: { kind: "kind", key: "key", createdAt: "created_at" } },
}));
vi.mock("next/headers", () => ({ headers: async () => ({ get: (k: string) => state.headers.get(k) ?? null }) }));

import { clientIp, HOUR, takeToken } from "./rate-limit";

const ago = (ms: number) => new Date(Date.now() - ms);
const limits = [
  { key: "s:me", max: 2, windowMs: HOUR, message: "visitor limit" },
  { key: "global", max: 5, windowMs: HOUR, message: "site limit" },
];

beforeEach(() => {
  state.rows = [];
  state.inserted = [];
  state.headers = new Map();
});

describe("takeToken", () => {
  it("allows under every limit and records one event per key", async () => {
    state.rows = [{ key: "s:me", at: ago(1000) }];
    expect(await takeToken("run", limits)).toBeNull();
    expect(state.inserted).toEqual([{ kind: "run", key: "s:me" }, { kind: "run", key: "global" }]);
  });

  it("refuses at the limit, says which one, and records nothing", async () => {
    state.rows = [{ key: "s:me", at: ago(1000) }, { key: "s:me", at: ago(2000) }];
    expect(await takeToken("run", limits)).toBe("visitor limit");
    expect(state.inserted).toEqual([]);
  });

  it("checks the site-wide limit too", async () => {
    state.rows = Array.from({ length: 5 }, () => ({ key: "global", at: ago(1000) }));
    expect(await takeToken("run", limits)).toBe("site limit");
  });

  it("ignores events older than that limit's own window", async () => {
    const short = [{ key: "global", max: 1, windowMs: 30_000, message: "cooldown" }, { key: "s:me", max: 6, windowMs: HOUR, message: "hourly" }];
    state.rows = [{ key: "global", at: ago(60_000) }]; // outside the 30s cooldown
    expect(await takeToken("reset", short)).toBeNull();
  });
});

describe("clientIp", () => {
  it("takes the first x-forwarded-for hop", async () => {
    state.headers.set("x-forwarded-for", "203.0.113.7, 10.0.0.1");
    expect(await clientIp()).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then 'unknown'", async () => {
    state.headers.set("x-real-ip", "198.51.100.2");
    expect(await clientIp()).toBe("198.51.100.2");
    state.headers.clear();
    expect(await clientIp()).toBe("unknown");
  });
});
