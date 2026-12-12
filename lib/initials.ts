/**
 * Avatar initials: first letter of the first word + first letter of the last word
 * ("Ajay Gupta" → "AG"). One word gives one letter; no name falls back to the email.
 */
export function initials(name: string | null | undefined, email?: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  const first = (w: string) => w.match(/[\p{L}\p{N}]/u)?.[0] ?? "";
  if (words.length >= 2) return (first(words[0]) + first(words.at(-1)!)).toUpperCase();
  if (words.length === 1) return first(words[0]).toUpperCase();
  return first(email ?? "").toUpperCase() || "?";
}
