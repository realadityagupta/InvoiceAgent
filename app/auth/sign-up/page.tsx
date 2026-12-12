import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/user";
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
  // Already signed in: nothing to do here.
  if (await getUser()) redirect("/invoices");
  return <AuthForm mode="sign-up" next={typeof next === "string" ? next : undefined} />;
}
