// Dev helper: runs the upload text extraction on local files without the UI.
// Usage: npx tsx scripts/try-upload.ts <file> [more files...]
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import fs from "node:fs";

async function main() {
  const { extractInvoiceText } = await import("../lib/upload/extract");
  for (const file of process.argv.slice(2)) {
    const t0 = Date.now();
    try {
      const r = await extractInvoiceText(new Uint8Array(fs.readFileSync(file)));
      console.log(`\n== ${file}: ${r.kind}, ${r.source}, ${r.pages} page(s), ${r.text.length} chars, ${Date.now() - t0}ms\n${r.text}`);
    } catch (e) {
      console.log(`\n== ${file}: ${(e as Error).name}: ${(e as Error).message} (${Date.now() - t0}ms)`);
    }
  }
}

main();
