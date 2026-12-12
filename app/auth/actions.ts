"use server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { authLimitError } from "@/lib/rate-limit";

export type AuthState = { error?: string; notice?: string } | null;

/** Only same-site paths, so a crafted ?next= link can't send people to another website. */
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/invoices";
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const limited = await authLimitError("sign-in", email);
  if (limited) return { error: limited };
  const { error } = await auth.signIn.email({ email, password });
  if (error) return { error: error.message || "Wrong email or password." };
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_: AuthState, form: FormData): Promise<AuthState> {
  const name = field(form, "name");
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  if (!name || !email) return { error: "Enter your name and email." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  if (password.length > 128) return { error: "Use a password of at most 128 characters." };
  const limited = await authLimitError("sign-up", email);
  if (limited) return { error: limited };
  const { error } = await auth.signUp.email({ name, email, password });
  if (error) return { error: error.message || "Could not create the account." };
  // New accounts go straight in. Sign-up normally starts a session already; if it didn't,
  // sign in with the same details. Only email verification (if switched on in Neon) stops this.
  const { data } = await auth.getSession();
  if (!data?.user) {
    const signedIn = await auth.signIn.email({ email, password });
    if (signedIn.error) return { notice: "Account created. Check your email to verify it, then sign in." };
  }
  redirect(safeNext(form.get("next")));
}

export async function signOutAction() {
  await auth.signOut();
  redirect("/");
}
