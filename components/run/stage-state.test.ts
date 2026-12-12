import { describe, expect, it } from "vitest";
import { stageStates } from "./stage-state";
import type { CheckItem } from "./checklist";

const line = (tool: string, icon: CheckItem["icon"]): CheckItem => ({ key: `${tool}-${icon}-${Math.random()}`, tool, icon, text: tool });
const states = (items: CheckItem[], running: boolean, outcome: "ok" | "bad" | "wait" | null = null) => stageStates(items, running, outcome).map((s) => s.state);

describe("stageStates", () => {
  it("lights the first step before anything has happened", () => {
    expect(states([], true)).toEqual(["active", "todo", "todo", "todo"]);
  });

  it("keeps a step working (not green) while more lookups in it may follow", () => {
    const items = [line("extract_invoice", "ok"), line("get_vendor", "ok")];
    expect(states(items, true)).toEqual(["ok", "active", "todo", "todo"]);
  });

  it("shows a problem at once and never a green Decide while running", () => {
    const items = [line("extract_invoice", "ok"), line("get_vendor", "ok"), line("get_purchase_order", "ok"), line("three_way_match", "bad"), line("flag_invoice", "info")];
    expect(states(items, true)).toEqual(["ok", "ok", "bad", "bad"]);
  });

  it("never shows Decide green before the final answer, even after approve-free steps", () => {
    const items = [line("extract_invoice", "ok"), line("get_vendor", "ok"), line("three_way_match", "ok")];
    const running = states(items, true);
    expect(running[3]).not.toBe("ok");
    expect(running[2]).toBe("active");
  });

  it("waits for you, then takes the final answer", () => {
    const items = [line("extract_invoice", "ok"), line("get_vendor", "ok"), line("three_way_match", "ok"), line("approve_payment", "wait")];
    expect(states(items, false, "wait")).toEqual(["ok", "ok", "ok", "wait"]);
    expect(states([...items.slice(0, 3), line("approve_payment", "ok")], false, "ok")).toEqual(["ok", "ok", "ok", "ok"]);
  });

  it("marks steps that were never needed as skipped, not passed", () => {
    const items = [line("extract_invoice", "ok"), line("flag_invoice", "info")];
    expect(states(items, false, "bad")).toEqual(["ok", "skip", "skip", "bad"]);
  });
});
