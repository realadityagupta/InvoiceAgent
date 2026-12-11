// Best-effort reading of a plain-text invoice for display only (the agent does the real extraction).
export type PaperInvoice = {
  from: string | null;
  number: string | null;
  date: string | null;
  po: string | null;
  lines: { sku: string | null; description: string; qty: string; unit: string; amount: string }[];
  totals: { label: string; value: string }[];
  notes: string | null;
  extra: string[]; // other "Key: value" lines we don't place specially
};

const FIELD: Record<string, keyof Pick<PaperInvoice, "from" | "number" | "date" | "po">> = {
  from: "from", vendor: "from", supplier: "from",
  "invoice no": "number", "invoice number": "number", "invoice #": "number",
  date: "date", "invoice date": "date",
  "po reference": "po", po: "po", "po number": "po",
};

export function parseInvoiceText(raw: string): PaperInvoice | null {
  const out: PaperInvoice = { from: null, number: null, date: null, po: null, lines: [], totals: [], notes: null, extra: [] };
  let header: string[] | null = null;
  for (const rawLine of raw.split("\n")) {
    const line = rawLine.trim();
    if (!line || /^invoice$/i.test(line)) continue;
    if (line.includes("|")) {
      const cells = line.split("|").map((c) => c.trim());
      if (!header) { header = cells.map((c) => c.toLowerCase()); continue; }
      const get = (name: string) => cells[header!.findIndex((h) => h.includes(name))] ?? "";
      out.lines.push({ sku: get("sku") || null, description: get("desc") || cells[0], qty: get("qty"), unit: get("unit") || get("price"), amount: get("amount") });
      continue;
    }
    const m = line.match(/^([^:]{1,30}):\s*(.*)$/);
    if (!m) { out.extra.push(line); continue; }
    const key = m[1].trim().toLowerCase();
    const value = m[2].trim();
    if (key === "notes" || key === "note") out.notes = value;
    else if (/subtotal|tax|total/.test(key)) out.totals.push({ label: m[1].trim(), value });
    else if (FIELD[key]) out[FIELD[key]] = value === "(none)" ? null : value;
    else out.extra.push(line);
  }
  // Only worth a layout if it looks like an invoice.
  return out.lines.length && (out.from || out.number) ? out : null;
}
