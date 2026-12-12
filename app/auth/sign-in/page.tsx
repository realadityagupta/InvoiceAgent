import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/user";
import { safeNext } from "@/lib/auth/next";
import { AuthForm } from "../auth-form";

export default function SignInPage(props: PageProps<"/auth/sign-in">) {
  return (
    <Suspense>
      <SignIn searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SignIn({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  // Already signed in: go where the link was heading (same-site paths only), else to the bills.
  if (await getUser()) redirect(safeNext(next));
  return <AuthForm mode="sign-in" next={typeof next === "string" ? next : undefined} />;
}
