import type { Metadata } from "next";
import { BRAND } from "@/components/logo";
import { COPYRIGHT, OWNER } from "@/lib/owner";

export const metadata: Metadata = { title: `Copyright & terms · ${BRAND}` };

const SECTIONS = [
  {
    title: "Ownership",
    text: `${BRAND}, including its source code, design, user interface, graphics, logo, robot character, text and documentation, is the original work of ${OWNER} and is protected by copyright law, including the Indian Copyright Act, 1957, and international copyright treaties such as the Berne Convention. ${OWNER} is the sole author and owner.`,
  },
  {
    title: "What you may do",
    text: `You may use this website to try the demo and check sample bills for your own personal or evaluation purposes.`,
  },
  {
    title: "What you may not do",
    text: `Without ${OWNER}'s prior written permission, you may not copy, reproduce, republish, modify, sell, redistribute or create derivative works from any part of ${BRAND}, remove or alter any copyright notice or watermark, or present this work, in whole or in part, as your own.`,
  },
  {
    title: "Trademarks",
    text: `The ${BRAND} name and logo identify this project by ${OWNER}. Other names mentioned belong to their respective owners. Suppliers and amounts in the demo are fictional.`,
  },
  {
    title: "Your data",
    text: `Bills you add stay private to your account. This is a demo: do not upload real confidential documents. The service is provided "as is", without warranties of any kind.`,
  },
  {
    title: "Permissions and contact",
    text: `For licensing, collaboration or permission requests, contact ${OWNER}.`,
  },
];

export default function LegalPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-sm font-semibold text-blue-600">Legal</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Copyright &amp; terms of use</h1>
        <p className="mt-2 text-sm text-slate-600">{COPYRIGHT}</p>
      </header>
      <div className="space-y-4">
        {SECTIONS.map((s) => (
          <section key={s.title} className="rounded-2xl border bg-white p-5 shadow-sm">
            <h2 className="font-semibold">{s.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
