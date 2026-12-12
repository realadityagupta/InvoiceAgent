import { describe, expect, it } from "vitest";
import { cleanText, sniffFileKind, uploadLabel } from "./file";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("sniffFileKind", () => {
  it("recognises real file signatures", () => {
    expect(sniffFileKind(ascii("%PDF-1.7\n..."))).toBe("pdf");
    expect(sniffFileKind(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe("jpeg");
    expect(sniffFileKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("png");
    expect(sniffFileKind(ascii("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("webp");
  });

  it.each([
    ["plain text named .pdf", ascii("hello")],
    ["HTML", ascii("<html><script>alert(1)</script>")],
    ["SVG (can carry scripts)", ascii("<svg xmlns='http://www.w3.org/2000/svg'>")],
    ["ZIP / Office file", bytes(0x50, 0x4b, 0x03, 0x04)],
    ["GIF", ascii("GIF89a")],
    ["RIFF that isn't WebP (WAV)", ascii("RIFF\u0000\u0000\u0000\u0000WAVEfmt ")],
    ["empty", bytes()],
  ])("refuses %s", (_, b) => {
    expect(sniffFileKind(b)).toBeNull();
  });
});

describe("cleanText", () => {
  it("normalises line endings, trailing spaces and blank runs", () => {
    expect(cleanText("  a  \r\nb\t\r\n\r\n\r\n\r\nc  ")).toBe("a\nb\n\nc");
  });
  it("drops control and invisible characters but keeps tabs inside lines", () => {
    expect(cleanText("To\u0000tal:​ $5 \tx\u0007")).toBe("Total: $5\tx");
  });
});

describe("uploadLabel", () => {
  it("uses the file name without its extension", () => {
    expect(uploadLabel("Acme INV-1099.pdf")).toBe("Uploaded: Acme INV-1099");
  });
  it("strips markup-like characters and limits length", () => {
    expect(uploadLabel("<img src=x onerror=alert(1)>.jpg")).toBe("Uploaded: img src x onerror alert(1)");
    expect(uploadLabel(`${"a".repeat(200)}.png`)).toHaveLength("Uploaded: ".length + 60);
  });
  it("falls back when nothing usable is left", () => {
    expect(uploadLabel("<>.pdf")).toBe("Uploaded: invoice");
  });
});
