"use client";
import { useActionState, useId, useState } from "react";
import { AlertCircle, Building2, LoaderCircle, PackageCheck, Plus, ReceiptText, ShoppingCart, Trash2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usd } from "@/lib/ui-text";
import { ORDER_LIMITS } from "@/lib/orders/validate";
import { FileFill } from "@/components/file-fill";
import { createOrder, readOrderFile } from "../actions";

type Vendor = { id: number; name: string; email: string };
type Line = { key: number; sku: string; description: string; qty: string; price: string };

const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10";

let nextKey = 1;
const blankLine = (): Line => ({ key: nextKey++, sku: "", description: "", qty: "", price: "" });

const qtyOf = (l: Line) => (/^\d+$/.test(l.qty) ? Number(l.qty) : 0);
const priceOf = (l: Line) => {
  const n = Number(l.price.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function OrderForm({ vendors, suggestedNumber }: { vendors: Vendor[]; suggestedNumber: string }) {
  const [state, action, pending] = useActionState(createOrder, null);
  const [mode, setMode] = useState<"existing" | "new">(vendors.length ? "existing" : "new");
  const [vendorId, setVendorId] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newTaxId, setNewTaxId] = useState("");
  const [poNumber, setPoNumber] = useState(suggestedNumber);
  const [lines, setLines] = useState<Line[]>(() => [blankLine()]);

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: number) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : [blankLine()]));

  const fillFromFile = async (fd: FormData) => {
    const r = await readOrderFile(fd);
    if ("error" in r) return r;
    const p = r.prefill;
    if (p.supplier.mode === "existing") {
      setMode("existing");
      setVendorId(String(p.supplier.vendorId));
    } else if (p.supplier.name) {
      setMode("new");
      setNewName(p.supplier.name);
      setNewEmail(p.supplier.email);
      setNewTaxId(p.supplier.taxId);
    }
    if (p.poNumber) setPoNumber(p.poNumber);
    if (p.lines.length) setLines(p.lines.map((l) => ({ key: nextKey++, ...l })));
    return { notes: p.notes };
  };

  const filled = lines.filter((l) => l.sku || l.description || l.qty || l.price);
  const units = filled.reduce((n, l) => n + qtyOf(l), 0);
  const total = filled.reduce((n, l) => n + qtyOf(l) * priceOf(l), 0);
  const supplierName = mode === "new" ? newName.trim() : vendors.find((v) => String(v.id) === vendorId)?.name;

  return (
    <form action={action} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <input type="hidden" name="supplierMode" value={mode} />

      <div className="space-y-5 rounded-3xl border bg-white p-5 shadow-[0_12px_40px_rgb(15_23_42/0.06)] sm:p-7">
        <FileFill
          title="Have the order as a file? Fill this form from it"
          hint="Drop a PDF or photo of a purchase order or quote. BillBot reads it; you check it."
          read={fillFromFile}
        />

        {/* 1 · Supplier */}
        <Section n={1} title="Supplier" hint="Who you are buying from.">
          {vendors.length > 0 && (
            <div className="mb-3 inline-flex rounded-xl bg-slate-100 p-1 text-sm" role="radiogroup" aria-label="Supplier">
              {(["existing", "new"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={cn("rounded-lg px-3 py-1.5 font-medium transition", mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
                >
                  {m === "existing" ? "From my suppliers" : "New supplier"}
                </button>
              ))}
            </div>
          )}
          {mode === "existing" ? (
            <label className="block">
              <span className="sr-only">Supplier</span>
              <select name="vendorId" required value={vendorId} onChange={(e) => setVendorId(e.target.value)} className={cn(field, "appearance-none py-2.5")}>
                <option value="" disabled>Choose a supplier…</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}{v.email ? ` · ${v.email}` : ""}</option>
                ))}
              </select>
            </label>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Company name" className="sm:col-span-2">
                <input name="supplierName" required maxLength={ORDER_LIMITS.maxText} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Sharma Furniture Pvt Ltd" className={field} />
              </Field>
              <Field label="Billing email" optional>
                <input name="supplierEmail" type="email" maxLength={ORDER_LIMITS.maxText} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="accounts@supplier.com" className={field} />
              </Field>
              <Field label="Tax ID / GSTIN" optional>
                <input name="supplierTaxId" maxLength={40} value={newTaxId} onChange={(e) => setNewTaxId(e.target.value)} placeholder="e.g. 27AAACS1234A1Z5" className={field} />
              </Field>
              <p className="text-xs text-slate-500 sm:col-span-2">Use the name exactly as it appears on their bills, so BillBot can recognise them.</p>
            </div>
          )}
        </Section>

        <hr className="border-slate-100" />

        {/* 2 · Order number */}
        <Section n={2} title="Order number" hint="Suppliers print this on their bill. It links the bill back to this order.">
          <input
            name="poNumber"
            required
            maxLength={40}
            value={poNumber}
            onChange={(e) => setPoNumber(e.target.value)}
            className={cn(field, "max-w-xs font-mono tracking-wide")}
            aria-label="Order number"
          />
        </Section>

        <hr className="border-slate-100" />

        {/* 3 · Items */}
        <Section n={3} title="Items" hint="What you ordered and the price you agreed for one unit.">
          <div className="hidden grid-cols-[8rem_minmax(0,1fr)_5rem_7rem_6rem_2rem] gap-2 px-1 pb-1.5 text-[11px] font-medium tracking-wide text-slate-400 uppercase md:grid">
            <span>Item code</span><span>Description</span><span>Qty</span><span>Unit price</span><span className="text-right">Line total</span><span />
          </div>
          <ul className="space-y-2">
            {lines.map((l, i) => {
              const lineTotal = qtyOf(l) * priceOf(l);
              return (
                <li key={l.key} className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50/70 p-2.5 ring-1 ring-slate-100 md:grid-cols-[8rem_minmax(0,1fr)_5rem_7rem_6rem_2rem] md:items-center md:bg-transparent md:p-0 md:ring-0">
                  <input name="sku" value={l.sku} onChange={(e) => update(l.key, { sku: e.target.value })} placeholder="CH-ERG-01" aria-label={`Item ${i + 1} code`} maxLength={40} className={cn(field, "font-mono text-xs uppercase")} />
                  <input name="description" value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} placeholder="Ergonomic office chair" aria-label={`Item ${i + 1} description`} maxLength={ORDER_LIMITS.maxText} className={field} />
                  <input name="qty" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value.replace(/\D/g, "") })} placeholder="100" inputMode="numeric" aria-label={`Item ${i + 1} quantity`} className={cn(field, "tabular-nums")} />
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400">$</span>
                    <input name="price" value={l.price} onChange={(e) => update(l.key, { price: e.target.value.replace(/[^\d.]/g, "") })} placeholder="500.00" inputMode="decimal" aria-label={`Item ${i + 1} unit price`} className={cn(field, "pl-6 tabular-nums")} />
                  </div>
                  <span className={cn("self-center text-right text-sm tabular-nums", lineTotal ? "font-medium text-slate-800" : "text-slate-300")}>{usd(lineTotal)}</span>
                  <button type="button" onClick={() => remove(l.key)} aria-label={`Remove item ${i + 1}`} className="flex size-8 items-center justify-center justify-self-end rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" size="sm" disabled={lines.length >= ORDER_LIMITS.maxLines} onClick={() => setLines((ls) => [...ls, blankLine()])}>
              <Plus className="size-3.5" /> Add item
            </Button>
            <p className="text-xs text-slate-500">Tip: use the supplier&apos;s item codes. BillBot matches bill lines by these codes.</p>
          </div>
        </Section>
      </div>

      {/* Summary */}
      <aside className="space-y-4 lg:sticky lg:top-28">
        <div className="rounded-3xl border bg-white p-5 shadow-[0_12px_40px_rgb(15_23_42/0.06)]">
          <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Order summary</p>
          <p className="mt-2 font-mono text-sm font-semibold text-slate-700">{poNumber.trim().toUpperCase() || "—"}</p>
          <p className={cn("flex items-center gap-1.5 text-sm", supplierName ? "text-slate-700" : "text-slate-400")}>
            <Building2 className="size-3.5 shrink-0" /> <span className="truncate">{supplierName || "No supplier yet"}</span>
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Items</dt><dd className="text-lg font-semibold tabular-nums">{filled.length}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Units</dt><dd className="text-lg font-semibold tabular-nums">{units.toLocaleString("en-US")}</dd></div>
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-dashed pt-4">
            <span className="text-sm text-slate-500">Order total</span>
            <span className="text-2xl font-bold tracking-tight tabular-nums">{usd(total)}</span>
          </div>

          {state?.error && (
            <p role="alert" className="mt-4 flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> {state.error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending} className="mt-4 h-10 w-full">
            {pending ? <><LoaderCircle className="size-4 animate-spin" /> Saving…</> : <><ShoppingCart className="size-4" /> Save order</>}
          </Button>
        </div>

        <div className="rounded-3xl border border-dashed p-5">
          <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">What happens next</p>
          <ol className="mt-3 space-y-3 text-sm">
            <Step Icon={ShoppingCart} title="Order saved" text="Your record of what you agreed to buy." active />
            <Step Icon={Truck} title="Goods arrive" text="You note how many actually came." />
            <Step Icon={ReceiptText} title="Bill arrives" text="BillBot checks it against this order and the delivery." />
            <Step Icon={PackageCheck} title="You approve" text="Only correct amounts get paid." last />
          </ol>
        </div>
      </aside>
    </form>
  );
}

function Section({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-start gap-3">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">{n}</span>
        <div>
          <h2 id={id} className="leading-6 font-semibold">{title}</h2>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
      </div>
      <div className="sm:pl-9">{children}</div>
    </section>
  );
}

function Field({ label, optional, className, children }: { label: string; optional?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-xs font-medium text-slate-600">
        {label} {optional && <span className="font-normal text-slate-400">(optional)</span>}
      </span>
      {children}
    </label>
  );
}

function Step({ Icon, title, text, active, last }: { Icon: React.ElementType; title: string; text: string; active?: boolean; last?: boolean }) {
  return (
    <li className="relative flex gap-3">
      {!last && <span className="absolute top-7 bottom-[-0.75rem] left-[13px] w-px bg-slate-200" aria-hidden />}
      <span className={cn("relative flex size-7 shrink-0 items-center justify-center rounded-full", active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500")}>
        <Icon className="size-3.5" />
      </span>
      <div>
        <p className={cn("font-medium", active ? "text-slate-900" : "text-slate-700")}>{title}</p>
        <p className="text-xs text-slate-500">{text}</p>
      </div>
    </li>
  );
}
