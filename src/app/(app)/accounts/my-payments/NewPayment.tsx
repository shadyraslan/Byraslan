"use client";
import { useState, useTransition } from "react";
import { uploadPhoto, photoUrl } from "@/lib/img";
import { savePayment } from "./actions";

export const VIA: [string, string][] = [["pocket", "من جيبي"], ["bank", "البنك"], ["safe", "خزنة الإدارة"], ["wallet", "إنستاباي / محفظة"], ["other", "حاجة تانية"]];

/** فورم سريع: المبلغ، اتصرف على إيه، دفعت منين، وصور اختياري */
export default function NewPayment() {
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  const [amt, setAmt] = useState(""); const [note, setNote] = useState(""); const [via, setVia] = useState("pocket"); const [day, setDay] = useState(today);
  const [photos, setPhotos] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="card" style={{ display: "grid", gap: 10 }}>
      <b style={{ fontSize: 16 }}>➕ صرفية جديدة</b>
      <div className="row">
        <label className="fld" style={{ flex: "1 1 140px" }}>المبلغ<input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" dir="ltr" placeholder="0" style={{ fontSize: 20, fontWeight: 700 }} /></label>
        <label className="fld">التاريخ<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
      </div>
      <label className="fld">اتصرف على إيه؟<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: صيانة تلاجة المعادي، دفعة لمورد الفراخ…" /></label>
      <div>
        <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>دفعت منين؟</div>
        <div className="row" style={{ gap: 6 }}>{VIA.map(([k, v]) => <button key={k} type="button" className={`btn${via === k ? " pri" : ""}`} onClick={() => setVia(k)}>{v}</button>)}</div>
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <label className="btn" style={{ cursor: "pointer" }}>{busy ? "بيرفع…" : "📎 صورة الدفع (اختياري)"}
          <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
            const fs = Array.from(e.target.files ?? []); e.target.value = ""; if (!fs.length) return; setBusy(true);
            try { const ps: string[] = []; for (const f of fs) ps.push(await uploadPhoto(f, "founder")); setPhotos((x) => [...x, ...ps]); } catch (er) { setMsg({ ok: false, t: String((er as Error).message ?? er) }); }
            setBusy(false);
          }} /></label>
        {photos.map((p, i) => <span key={p} className="row" style={{ gap: 2 }}><button type="button" className="btn" onClick={async () => { const u = await photoUrl(p); if (u) window.open(u, "_blank"); }}>🖼️ {i + 1}</button><button type="button" className="btn" onClick={() => setPhotos((x) => x.filter((y) => y !== p))}>✕</button></span>)}
      </div>
      <button className="btn pri" style={{ height: 46, fontSize: 16 }} disabled={pending || busy} onClick={() => start(async () => {
        const n = Number(amt.replace(/[^\d.]/g, ""));
        if (!n) { setMsg({ ok: false, t: "اكتب المبلغ" }); return; }
        const r = await savePayment(null, day, n, note, via, photos);
        if ("error" in r && r.error) { setMsg({ ok: false, t: r.error }); return; }
        setAmt(""); setNote(""); setPhotos([]); setVia("pocket"); setDay(today()); setMsg({ ok: true, t: "اتسجّلت ✓ — المحاسب هيرحّلها" });
      })}>{pending ? "…" : "سجّل"}</button>
      {msg && <div className={msg.ok ? "okmsg" : "badmsg"}>{msg.t}</div>}
    </div>
  );
}

export function Photos({ paths }: { paths: string[] }) {
  return <>{paths.map((p, i) => <button key={p} type="button" className="btn sm" onClick={async () => { const u = await photoUrl(p); if (u) window.open(u, "_blank"); }}>🖼️ {paths.length > 1 ? i + 1 : ""}</button>)}</>;
}
