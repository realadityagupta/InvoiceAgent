"use server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { authLimitError } from "@/lib/rate-limit";
import { safeNext } from "@/lib/auth/next";

export type AuthState = { error?: string; notice?: string } | null;

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/**
 * Our own wording for auth errors, chosen by error code. Neon's raw messages are never shown: their
 * wording can change between versions, and on sign-in they could hint whether an email is registered.
 */
const SIGN_IN_ERROR = "Wrong email or password.";
/** Codes that mean "these credentials don't work". All get the same answer, so it can't reveal which emails exist. */
const BAD_CREDENTIALS = new Set(["INVALID_CREDENTIALS", "INVALID_EMAIL_OR_PASSWORD", "INVALID_EMAIL", "INVALID_PASSWORD", "USER_NOT_FOUND", "CREDENTIAL_ACCOUNT_NOT_FOUND"]);
/** Anything else is our setup failing (e.g. INVALID_ORIGIN when this domain isn't trusted in Neon Auth), not the user. */
const AUTH_DOWN = "Sign-in isn't working right now. Please try again in a few minutes.";

function signInError(code?: string) {
  if (code?.toUpperCase() === "EMAIL_NOT_VERIFIED") return "Please verify your email first, using the link we sent you.";
  if (code && BAD_CREDENTIALS.has(code.toUpperCase())) return SIGN_IN_ERROR;
  console.error("sign-in failed for a reason other than credentials:", code ?? "no code");
  return AUTH_DOWN;
}

const SIGN_UP_ERRORS: Record<string, string> = {
  USER_ALREADY_EXISTS: "An account with this email already exists. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists. Sign in instead.",
  INVALID_EMAIL: "Enter a valid email address.",
  VALIDATION_ERROR: "Check your name, email and password, then try again.",
  PASSWORD_TOO_SHORT: "Use a password of at least 8 characters.",
  PASSWORD_TOO_LONG: "Use a password of at most 128 characters.",
};
function signUpError(code?: string) {
  const known = code && SIGN_UP_ERRORS[code.toUpperCase()];
  if (known) return known;
  console.error("sign-up failed:", code ?? "no code");
  return "Could not create the account. Please try again.";
}

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const limited = await authLimitError("sign-in", email);
  if (limited) return { error: limited };
  const { error } = await auth.signIn.email({ email, password });
  if (error) return { error: signInError(error.code) };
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
  if (error) return { error: signUpError(error.code) };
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
