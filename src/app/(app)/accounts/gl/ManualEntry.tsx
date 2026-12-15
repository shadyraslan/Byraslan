"use client";
import { useState } from "react";
import { postManual } from "./actions";

type Acc = { code: string; name: string };
type L = { account: string; debit: string; credit: string; note: string };
const blank = (): L => ({ account: "", debit: "", credit: "", note: "" });

/** قيد يدوي: سطور مدين ودائن لازم يتساووا. أمثلة: رصيد افتتاحي للخزن والبنك ورأس المال، إهلاك الشهر، تسوية فرق. */
export default function ManualEntry({ accounts, locs }: { accounts: Acc[]; locs: { id: string; name: string }[] }) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  const [day, setDay] = useState(today);
  const [memo, setMemo] = useState("");
  const [loc, setLoc] = useState("");
  const [rows, setRows] = useState<L[]>([blank(), blank()]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const num = (s: string) => Number(s) || 0;
  const D = rows.reduce((a, r) => a + num(r.debit), 0), C = rows.reduce((a, r) => a + num(r.credit), 0);
  const set = (i: number, k: keyof L, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    setBusy(true); setMsg(null);
    const lines = rows.filter((r) => r.account && (num(r.debit) || num(r.credit))).map((r) => ({ account: r.account, debit: num(r.debit), credit: num(r.credit), note: r.note || undefined }));
    const r = await postManual(day, memo, lines, loc || null);
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, t: `✓ تم تسجيل قيد #${r.id}` }); setRows([blank(), blank()]); setMemo(""); }
    else setMsg({ ok: false, t: r.error });
  };
  return (
    <div className="card">
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label className="fld">التاريخ<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label className="fld" style={{ flex: 2, minWidth: 220 }}>البيان<input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="مثلاً: رصيد افتتاحي ١ ديسمبر" /></label>
        <label className="fld">الفرع (اختياري)<select value={loc} onChange={(e) => setLoc(e.target.value)}><option value="">—</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      </div>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table>
          <thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>ملاحظة</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td style={{ minWidth: 220 }}><select value={r.account} onChange={(e) => set(i, "account", e.target.value)} style={{ width: "100%" }}><option value="">اختار الحساب</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></td>
                <td><input type="number" min={0} step="any" value={r.debit} onChange={(e) => set(i, "debit", e.target.value)} style={{ width: 110 }} /></td>
                <td><input type="number" min={0} step="any" value={r.credit} onChange={(e) => set(i, "credit", e.target.value)} style={{ width: 110 }} /></td>
                <td><input value={r.note} onChange={(e) => set(i, "note", e.target.value)} /></td>
                <td>{rows.length > 2 && <button className="btn sm ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>}</td>
              </tr>
            ))}
            <tr style={{ background: "var(--sunk)" }}><td><b>الإجمالي</b></td><td className="num"><b>{D.toLocaleString("en-US")}</b></td><td className="num"><b>{C.toLocaleString("en-US")}</b></td>
              <td colSpan={2} style={{ color: D && D === C ? "var(--ok, #16a34a)" : "var(--bad)" }}>{D && Math.abs(D - C) < 0.005 ? "متوازن ✓" : `الفرق ${(D - C).toLocaleString("en-US")}`}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        <button className="btn ghost" onClick={() => setRows([...rows, blank()])}>+ سطر</button>
        <button className="btn pri" disabled={busy || !memo || !D || Math.abs(D - C) >= 0.005} onClick={save}>سجّل القيد</button>
      </div>
      {msg && <div className={msg.ok ? "okmsg" : "badmsg"} style={{ marginTop: 8 }}>{msg.t}</div>}
    </div>
  );
}
