/**
 * Where to send someone after signing in: only same-site paths, so a crafted ?next= link can't
 * send people to another website. Browsers drop tabs/newlines and treat "\" like "/" when parsing
 * URLs, so "/\t/evil.com" would become "//evil.com": reject control characters and backslashes
 * outright, then parse against a fixed base and accept the result only if it stayed on that base.
 */
export function safeNext(value: unknown, fallback = "/invoices"): string {
  if (typeof value !== "string" || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  const base = "http://local.invalid";
  const url = new URL(value, base);
  return url.origin === base ? url.pathname + url.search + url.hash : fallback;
}
