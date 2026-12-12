import { describe, expect, it } from "vitest";
import { safeNext } from "./next";

describe("safeNext", () => {
  it("keeps same-site paths, with query and hash", () => {
    expect(safeNext("/audit")).toBe("/audit");
    expect(safeNext("/invoices/3?x=1#top")).toBe("/invoices/3?x=1#top");
  });

  it.each([
    ["protocol-relative", "//evil.example"],
    ["backslash", "/\\evil.example"],
    ["tab bypass", "/\t/evil.example"],
    ["newline bypass", "/\n/evil.example"],
    ["carriage return", "/\r/evil.example"],
    ["absolute URL", "https://evil.example"],
    ["javascript: URL", "javascript:alert(1)"],
    ["relative path", "invoices"],
    ["empty", ""],
  ])("rejects %s", (_, value) => {
    expect(safeNext(value)).toBe("/invoices");
  });

  it("rejects non-strings and uses the given fallback", () => {
    expect(safeNext(null)).toBe("/invoices");
    expect(safeNext(undefined, "/")).toBe("/");
    expect(safeNext(42)).toBe("/invoices");
  });

  it("leaves percent-encoded characters encoded (they stay a path on this site)", () => {
    expect(safeNext("/%2F%2Fevil.example")).toBe("/%2F%2Fevil.example");
  });
});
