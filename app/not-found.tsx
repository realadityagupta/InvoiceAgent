import Link from "next/link";
import { RobotHead } from "@/components/robot-head";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <RobotHead size={72} track="none" />
      <p className="font-mono text-sm text-blue-600">404</p>
      <h1 className="text-2xl font-bold tracking-tight">This page isn&apos;t on file</h1>
      <p className="text-slate-600">
        The link may be old, or the bill or order may have been removed.
      </p>
      <div className="flex gap-2">
        <Link href="/" className={buttonVariants()}>Home</Link>
        <Link href="/invoices" className={buttonVariants({ variant: "outline" })}>Your bills</Link>
      </div>
    </div>
  );
}
