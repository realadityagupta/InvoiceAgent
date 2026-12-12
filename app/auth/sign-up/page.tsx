import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/user";
import { safeNext } from "@/lib/auth/next";
import { AuthForm } from "../auth-form";

export default function SignUpPage(props: PageProps<"/auth/sign-up">) {
  return (
    <Suspense>
      <SignUp searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SignUp({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  // Already signed in: go where the link was heading (same-site paths only), else to the bills.
  if (await getUser()) redirect(safeNext(next));
  return <AuthForm mode="sign-up" next={typeof next === "string" ? next : undefined} />;
}
