// Neon Auth (managed Better Auth). Users and sessions live in the `neon_auth` schema of our own
// Neon database; the browser only ever talks to /api/auth on this site, which proxies to Neon.
import { createNeonAuth } from "@neondatabase/auth/next/server";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});
