"use client";
import { startTransition, useActionState, useRef, useState, useTransition } from "react";
import { FileText, ImageIcon, LoaderCircle, RotateCcw, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ACCEPT, UPLOAD_LIMITS } from "@/lib/upload/file";
import { createInvoiceFromText, resetDemo, uploadInvoice } from "./actions";

const MB = 1024 * 1024;
const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Upload a PDF or a photo of a bill. The server reads its text; the agent then checks it as usual. */
export function UploadInvoiceDialog() {
  const [state, action, pending] = useActionState(uploadInvoice, null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Quick checks in the browser for instant feedback; the server checks everything again.
  const choose = (f: File | null | undefined) => {
    setProblem(null);
    if (!f) return;
    if (f.type && !OK_TYPES.includes(f.type)) return setProblem("Please choose a PDF, JPG, PNG or WebP file.");
    if (f.size > UPLOAD_LIMITS.maxBytes) return setProblem("The file is larger than 4 MB. Please choose a smaller file.");
    setFile(f);
    // Keep the form's file input in sync when the file was dropped rather than picked.
    if (input.current && input.current.files?.[0] !== f) {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.current.files = dt.files;
    }
  };
  const clear = () => {
    setFile(null);
    setProblem(null);
    if (input.current) input.current.value = "";
  };
  const error = problem ?? state?.error;
  // Submit the file kept in state. A plain <form action> would let React clear the file input after a
  // server error, leaving the file shown here but the next submit silently blocked.
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file || pending) return;
    const fd = new FormData();
    fd.append("file", file);
    startTransition(() => action(fd));
  };
  const isPdf = file?.type === "application/pdf" || file?.name.toLowerCase().endsWith(".pdf");

  return (
    <Dialog onOpenChange={(open) => !open && !pending && clear()}>
      <DialogTrigger render={<Button />}>
        <Upload className="size-4" /> Upload bill
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload a bill</DialogTitle>
          <DialogDescription>
            A PDF or a clear photo of a supplier invoice. BillBot reads the text, then checks it against your orders and deliveries.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition",
              dragging ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50",
              pending && "pointer-events-none opacity-60",
            )}
          >
            <input
              ref={input}
              type="file"
              name="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            {file ? (
              <span className="flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left shadow-sm ring-1 ring-slate-200">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  {isPdf ? <FileText className="size-5" /> : <ImageIcon className="size-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{file.name}</span>
                  <span className="block text-xs text-slate-500">{(file.size / MB).toFixed(file.size < MB ? 2 : 1)} MB</span>
                </span>
                {!pending && (
                  <button type="button" onClick={(e) => { e.preventDefault(); clear(); }} aria-label="Remove file" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                    <X className="size-4" />
                  </button>
                )}
              </span>
            ) : (
              <>
                <span className="flex size-12 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200">
                  <Upload className="size-5" />
                </span>
                <span className="text-sm font-medium">Drop a file here, or <span className="text-blue-600 underline-offset-2 hover:underline">choose one</span></span>
                <span className="text-xs text-slate-500">PDF, JPG, PNG or WebP · up to 4 MB · PDFs up to {UPLOAD_LIMITS.maxPdfPages} pages</span>
              </>
            )}
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <p className="text-xs text-slate-500">Only the text is kept, not the file. Please use demo bills, not real confidential ones.</p>
          <Button type="submit" disabled={!file || pending} className="w-full">
            {pending ? <><LoaderCircle className="size-4 animate-spin" /> Reading your bill…</> : "Upload and open"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PasteInvoiceDialog() {
  const [state, action, pending] = useActionState(createInvoiceFromText, null);
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Paste invoice text</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste an invoice</DialogTitle>
          <DialogDescription>
            Plain text from a supplier invoice. The agent will extract it, look up the PO and receipt, and decide.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-3">
          <Textarea name="text" rows={12} className="font-mono text-xs" placeholder={"INVOICE\nFrom: Acme Steel Ltd\nInvoice No: INV-2001\nPO Reference: PO-2002\n..."} />
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Create and open"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** With no data yet it loads the samples; otherwise it starts this account's demo over. */
export function ResetDemoButton({ empty = false }: { empty?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant={empty ? "default" : "outline"}
      disabled={pending}
      onClick={() => {
        if (!empty && !confirm("Start over? Every bill goes back to \"Not checked yet\", pasted bills are removed and your History is cleared.")) return;
        start(async () => {
          const res = await resetDemo();
          if (res?.error) alert(res.error);
        });
      }}
    >
      <RotateCcw className={pending ? "size-4 animate-spin [animation-direction:reverse]" : "size-4"} />
      {pending ? (empty ? "Loading…" : "Resetting…") : empty ? "Load sample data" : "Reset demo"}
    </Button>
  );
}
