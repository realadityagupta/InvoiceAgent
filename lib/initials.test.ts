import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("uses the first letters of the first and last words", () => {
    expect(initials("Ajay Gupta")).toBe("AG");
    expect(initials("  mary   ann   smith ")).toBe("MS");
  });
  it("uses one letter for a one-word name", () => expect(initials("Priya")).toBe("P"));
  it("falls back to the email, then to ?", () => {
    expect(initials("", "zed@example.com")).toBe("Z");
    expect(initials(null)).toBe("?");
  });
  it("skips punctuation", () => expect(initials("(Dr.) Ravi Kumar")).toBe("DK"));
});
