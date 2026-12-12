// Pure helpers for invoice uploads (no I/O), shared by the server action and tests.

export const UPLOAD_LIMITS = {
  /** Vercel rejects request bodies over 4.5 MB, so files stay under 4 MB (multipart adds a little). */
  maxBytes: 4 * 1024 * 1024,
  maxPdfPages: 5,
  /** Scanned pages sent to the vision model: each one is a model call. */
  maxScannedPages: 3,
  /** Refuse decompression bombs: an image can be tiny on disk but huge in memory. */
  maxPixels: 40_000_000,
  /** Same cap as pasted text: the agent's extraction step reads the whole bill. */
  maxChars: 8000,
  minChars: 40,
} as const;

export type FileKind = "pdf" | "jpeg" | "png" | "webp";

export const ACCEPT = ".pdf,application/pdf,image/jpeg,image/png,image/webp";

/**
 * The file's real type from its first bytes ("magic numbers"), never from its name or the
 * browser-reported type, which the uploader controls. Anything else is refused.
 */
export function sniffFileKind(bytes: Uint8Array): FileKind | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf"; // %PDF-
  if (starts(0xff, 0xd8, 0xff)) return "jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}

/**
 * Normalises extracted text: unifies line endings, drops control characters (keeping tabs and
 * newlines), trims trailing spaces and collapses runs of blank lines. The result is still
 * untrusted data; the agent's extraction step treats it that way.
 */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]/g, "")
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A short inbox title: the uploaded file's name without its extension, made safe and short. */
export function uploadLabel(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[^\p{L}\p{N} ._()-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `Uploaded: ${(base || "invoice").slice(0, 60)}`;
}
