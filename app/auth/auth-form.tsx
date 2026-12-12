"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Lock, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RobotHead } from "@/components/robot-head";
import { cn } from "@/lib/utils";
import { signInAction, signUpAction, type AuthState } from "./actions";

const MIN_PASSWORD = 8;

function Field({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="group relative">
      <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600" />
      {children}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-3 pl-9 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10";

export function AuthForm({ mode, next }: { mode: "sign-in" | "sign-up"; next?: string }) {
  const signUp = mode === "sign-up";
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp ? signUpAction : signInAction, null);
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState("");
  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  const tooShort = signUp && password.length > 0 && password.length < MIN_PASSWORD;

  return (
    <div className="animate-rise mx-auto mt-6 w-full max-w-md">
      <div className="rounded-3xl border bg-white p-7 shadow-[0_12px_40px_rgb(15_23_42/0.08)] sm:p-8">
        <div className="flex flex-col items-center text-center">
          <RobotHead size={52} track="none" className="drop-shadow-sm" />
          <h1 className="mt-3 text-2xl font-bold tracking-tight">{signUp ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {signUp ? "Free to use. Your bills and history stay private to you." : "Sign in to check your supplier bills."}
          </p>
        </div>

        <form action={action} className="mt-6 space-y-3.5">
          {next && <input type="hidden" name="next" value={next} />}
          {signUp && (
            <label className="block">
              <span className="sr-only">Full name</span>
              <Field icon={UserRound}>
                <input name="name" autoComplete="name" required placeholder="Full name, e.g. Priya Sharma" className={inputClass} />
              </Field>
            </label>
          )}
          <label className="block">
            <span className="sr-only">Email</span>
            <Field icon={Mail}>
              <input name="email" type="email" autoComplete="email" required placeholder="Work email, e.g. you@company.com" className={inputClass} />
            </Field>
          </label>
          <label className="block">
            <span className="sr-only">Password</span>
            <Field icon={Lock}>
              <input
                name="password"
                type={show ? "text" : "password"}
                autoComplete={signUp ? "new-password" : "current-password"}
                minLength={signUp ? MIN_PASSWORD : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={signUp ? `Password, at least ${MIN_PASSWORD} characters` : "Your password"}
                aria-invalid={tooShort || undefined}
                aria-describedby={signUp ? "password-hint" : undefined}
                className={cn(inputClass, "pr-10", tooShort && "border-amber-400 focus:border-amber-500 focus:ring-amber-500/10")}
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </Field>
          </label>
          {signUp && (
            <p id="password-hint" className={cn("-mt-1.5 pl-1 text-xs transition-colors", tooShort ? "text-amber-600" : "text-slate-500")}>
              {tooShort ? `${MIN_PASSWORD - password.length} more character${MIN_PASSWORD - password.length === 1 ? "" : "s"} needed` : "Mix letters, numbers and symbols for a stronger password."}
            </p>
          )}

          {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
          {state?.notice && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.notice}</p>}

          <Button type="submit" size="lg" disabled={pending} className="h-11 w-full rounded-xl text-sm">
            {pending ? (signUp ? "Creating your account…" : "Signing in…") : signUp ? "Create account" : "Sign in"}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          {signUp ? (
            <>Already have an account? <Link className="font-medium text-blue-600 hover:underline" href={`/auth/sign-in${query}`}>Sign in</Link></>
          ) : (
            <>New to BillBot? <Link className="font-medium text-blue-600 hover:underline" href={`/auth/sign-up${query}`}>Create a free account</Link></>
          )}
        </p>
      </div>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
        <ShieldCheck className="size-3.5" /> Each account sees only its own bills, orders and history.
      </p>
    </div>
  );
}
