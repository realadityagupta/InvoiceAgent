import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "./server";

export type CurrentUser = { id: string; email: string; name: string };

/** The signed-in user, or null. Reads cookies, so call it inside a Suspense boundary. */
export async function getUser(): Promise<CurrentUser | null> {
  // Stop prerendering here, before Neon Auth reads cookies. Otherwise Next aborts that read
  // mid-call during the build and Neon Auth logs it as a "Cookie validation error".
  await connection();
  const { data } = await auth.getSession();
  const u = data?.user;
  return u ? { id: u.id, email: u.email, name: u.name } : null;
}

/** For pages and server actions: sends signed-out visitors to the sign-in page. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getUser();
  if (!user) redirect(next ? `/auth/sign-in?next=${encodeURIComponent(next)}` : "/auth/sign-in");
  return user;
}
