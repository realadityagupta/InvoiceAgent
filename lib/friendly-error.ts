// Turns any internal error text into a short, calm message for people. The raw text stays in
// the server log (and the developer timeline); it is never shown as the main message.

export type FriendlyError = { title: string; message: string; retry: boolean };

const RULES: { test: RegExp; title: string; message: string; retry?: boolean; keepRaw?: boolean }[] = [
  { test: /budget|come back tomorrow|limit of checks|checks for today|too many/i, title: "Daily limit reached", message: "", retry: false, keepRaw: true },
  { test: /already paid/i, title: "Already paid", message: "This bill has been paid, so it doesn't need another check.", retry: false },
  { test: /already being checked/i, title: "Already being checked", message: "This bill is being checked in another tab. This page will catch up by itself." , retry: false },
  { test: /sign in/i, title: "Please sign in again", message: "Your session ended. Sign in and try again.", retry: false },
  { test: /tools didn.t|tool server|mcp/i, title: "BillBot's tools didn't answer", message: "This is usually brief. Try again in a moment." },
  { test: /without submitting a decision|step/i, title: "I didn't reach a final answer", message: "That's rare. Running the check again usually works." },
  { test: /interrupted|network|fetch|connection|offline/i, title: "The connection dropped", message: "Check your internet connection, then try again." },
  { test: /ai service|agent hit an error|model|provider|rate/i, title: "The AI service had a hiccup", message: "The free AI service is sometimes busy. Try again in a moment." },
];

export function friendlyError(raw: string | null | undefined): FriendlyError {
  const text = (raw ?? "").trim();
  for (const r of RULES) {
    if (r.test.test(text)) return { title: r.title, message: r.keepRaw ? text : r.message, retry: r.retry ?? true };
  }
  return { title: "Something went wrong", message: "Try again in a moment. If it keeps happening, reload the page.", retry: true };
}
