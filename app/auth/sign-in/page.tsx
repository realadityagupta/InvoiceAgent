import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/user";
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
  // Already signed in: nothing to do here.
  if (await getUser()) redirect("/invoices");
  return <AuthForm mode="sign-in" next={typeof next === "string" ? next : undefined} />;
}
