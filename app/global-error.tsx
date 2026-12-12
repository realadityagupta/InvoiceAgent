"use client"; // Replaces the root layout when it fails, so it brings its own <html>, <body> and styles.

import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
        <title>Something went wrong · BillBot</title>
        <div className="max-w-md space-y-4 text-center">
          <h1 className="text-2xl font-bold tracking-tight">BillBot is having trouble</h1>
          <p className="text-slate-600">The site couldn&apos;t load. No payment was made. Please try again in a moment.</p>
          <button onClick={() => retry()} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
