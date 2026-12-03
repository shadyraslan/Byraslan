"use client";
import { useEffect, useState } from "react";
import { subscribe, clearDone, type QState } from "@/lib/uploadQueue";

/** شريط صغير تحت على الشمال بيبيّن الرفع اللي شغال في الخلفية في أي شاشة */
export default function UploadDock() {
  const [s, setS] = useState<QState | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => subscribe(setS), []);
  if (!s || !s.total) return null;
  const pct = Math.round((s.done / s.total) * 100);
  return (
    <div className="noprint" style={{ position: "fixed", insetInlineEnd: 16, bottom: 16, zIndex: 998, width: 300, background: "#121212", color: "#fff", borderRadius: 14, padding: "10px 12px", boxShadow: "0 10px 30px rgba(0,0,0,.3)", fontSize: 13 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
        <b>{s.running ? `⬆ ${s.title}: ${s.done} من ${s.total}` : `✓ ${s.title}: خلص ${s.done - s.failed.length} من ${s.total}`}</b>
        {!s.running && <button onClick={clearDone} style={{ background: "none", border: 0, color: "#F2B705", cursor: "pointer", fontWeight: 700 }}>✕</button>}
      </div>
      <div style={{ height: 6, background: "#333", borderRadius: 6, marginTop: 6 }}><div style={{ width: `${pct}%`, height: 6, background: "#F2B705", borderRadius: 6, transition: "width .3s" }} /></div>
      {s.running && <div style={{ color: "#aaa", marginTop: 4 }}>تقدر تتنقّل بين الشاشات عادي — ماتقفلش التاب ولا تعمل ريفرش لحد ما يخلص</div>}
      {!!s.failed.length && (
        <div style={{ marginTop: 6 }}>
          <button onClick={() => setOpen(!open)} style={{ background: "none", border: 0, color: "#ff8787", cursor: "pointer", padding: 0, fontWeight: 700 }}>{s.failed.length} ماترفعش {open ? "▲" : "▼"}</button>
          {open && <div style={{ maxHeight: 160, overflow: "auto", color: "#ffc9c9" }}>{s.failed.map((f, i) => <div key={i}>{f.name}: {f.error}</div>)}</div>}
        </div>
      )}
    </div>
  );
}
