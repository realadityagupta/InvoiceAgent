"use client";
import { useRef, useState, useTransition } from "react";
import { AlertCircle, FileText, LoaderCircle, Sparkles, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACCEPT, UPLOAD_LIMITS } from "@/lib/upload/file";

const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/**
 * A small drop zone that reads a file and fills the form around it. It is not a <form> itself, so it can
 * sit inside one. `read` returns an error message, or notes about what was filled.
 */
export function FileFill({ title, hint, read }: {
  title: string;
  hint: string;
  read: (fd: FormData) => Promise<{ error: string } | { notes: string[] }>;
}) {
  const [pending, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<{ name: string; notes: string[] } | { error: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const choose = (f: File | null | undefined) => {
    if (!f || pending) return;
    if (f.type && !OK_TYPES.includes(f.type)) return setResult({ error: "Please choose a PDF, JPG, PNG or WebP file." });
    if (f.size > UPLOAD_LIMITS.maxBytes) return setResult({ error: "The file is larger than 4 MB. Please choose a smaller file." });
    const fd = new FormData();
    fd.append("file", f);
    setResult(null);
    start(async () => {
      // A thrown error (network drop, expired session) must not reach the error page and wipe the form.
      try {
        const r = await read(fd);
        setResult("error" in r ? r : { name: f.name, notes: r.notes });
      } catch {
        setResult({ error: "Couldn't read the file. Check your connection and try again, or fill the form by hand." });
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  };

  return (
    <div className="space-y-2">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed px-4 py-3 transition",
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50",
          pending && "pointer-events-none",
        )}
      >
        {/* No name: the file never becomes part of the surrounding form. */}
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => choose(e.target.files?.[0])} disabled={pending} />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200">
          {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{pending ? "Reading the file…" : title}</span>
          <span className="block text-xs text-slate-500">{pending ? "This takes a few seconds. Nothing is saved yet." : hint}</span>
        </span>
        {!pending && <span className="hidden shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 sm:block">Choose file</span>}
      </label>

      {result && "error" in result && (
        <p role="alert" className="flex gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {result.error}
        </p>
      )}
      {result && "notes" in result && (
        <div role="status" className="rounded-xl bg-blue-50/70 px-3 py-2 text-sm text-blue-900 ring-1 ring-blue-100">
          <p className="flex items-center gap-1.5 font-medium">
            <Sparkles className="size-3.5" /> Filled from <FileText className="size-3.5" /> <span className="truncate">{result.name}</span>
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-blue-800">
            {result.notes.map((n) => <li key={n}>{n}</li>)}
            <li>Check everything below before saving. Nothing is saved until you press Save.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
