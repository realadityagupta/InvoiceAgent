import { ImageResponse } from "next/og";

export const alt = "BillBot: checks supplier bills before you pay";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CHECKS = ["Price matches the order", "Everything actually arrived", "Not billed twice"];

// Link preview shown when the site is shared on LinkedIn, X, WhatsApp, Slack and so on.
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #f8fafc 0%, #dbeafe 100%)", color: "#0f172a", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 24, background: "#ffffff", border: "3px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 52, height: 28, borderRadius: 14, background: "#0f172a", display: "flex", alignItems: "center", justifyContent: "space-around", padding: "0 8px" }}>
              <div style={{ width: 10, height: 10, borderRadius: 5, background: "#60a5fa" }} />
              <div style={{ width: 10, height: 10, borderRadius: 5, background: "#60a5fa" }} />
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>
            Bill<span style={{ color: "#2563eb" }}>Bot</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>Checks supplier bills before you pay.</div>
          <div style={{ fontSize: 30, color: "#475569" }}>Compares each bill with what you ordered and what arrived, then asks you.</div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {CHECKS.map((c) => (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 20px", borderRadius: 999, background: "#ffffff", border: "2px solid #bfdbfe", fontSize: 24 }}>
              <div style={{ width: 14, height: 14, borderRadius: 7, background: "#16a34a" }} />{c}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
