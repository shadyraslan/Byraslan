"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { updateItem, quickItem } from "./actions";

export type IRow = {
  id: number; name: string; icon: string | null; unit: string; demo: boolean; photo: boolean; code: string | null; barcodes: string[];
  qty: number; boxes: number; arm: string; kind: string; family: string; tags: string[]; plu: string | null; shelf: number | null; bought: boolean;
};

// نفس الحروف تتطابق: أ/إ/آ = ا، ى = ي، ة = ه، ومن غير تشكيل
const norm = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
const PAGE = 200;

/** البحث بيفلتر الجدول وانت بتكتب (زي صفحة الملصقات): كل كلمة لازم تبقى في الاسم أو الكود أو الباركود أو الهاشتاج */
/** اسم الصنف كخانة على طول + زرار حذف (عمر على طول، والباقي طلب لعمر) */
function QuickName({ r, approver }: { r: IRow; approver: boolean }) {
  const [v, setV] = useState(r.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const save = async () => {
    if (v.trim() === r.name || !v.trim()) { setV(r.name); return; }
    const x = await quickItem(r.id, "rename", v.trim());
    setMsg(x.ok ? (x.res === "requested" ? "⏳ اتبعت لعمر" : "✓ اتحفظ") : x.error ?? "حصل خطأ");
    if (!x.ok) setV(r.name);
  };
  const del = async () => {
    if (!confirm(approver ? `تحذف «${r.name}»؟ هيتقفل ويختفي من القوايم.` : `تطلب حذف «${r.name}»؟ الطلب هيروح لعمر.`)) return;
    const x = await quickItem(r.id, "delete");
    if (!x.ok) return setMsg(x.error ?? "حصل خطأ");
    if (x.res === "requested") setMsg("⏳ طلب الحذف اتبعت لعمر"); else setGone(true);
  };
  if (gone) return <span className="muted">اتحذف</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      {r.icon} <input value={v} onChange={(e) => { setV(e.target.value); setMsg(null); }} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(r.name); }}
        style={{ fontWeight: 700, minWidth: 180, height: 32 }} title="غيّر الاسم واضغط Enter" />
      <Link href={`/items/${r.id}`} className="muted" style={{ fontSize: 12 }}>فتح</Link>
      <button type="button" className="btn" onClick={del} style={{ height: 30, padding: "0 10px", color: "var(--bad)" }}>احذف</button>
      {msg && <span style={{ fontSize: 12, fontWeight: 700 }}>{msg}</span>}
    </span>
  );
}

export default function ItemsTable({ rows, q0, capped, edit, ARM, KIND, quick = false, approver = false }: { rows: IRow[]; q0: string; capped?: boolean; edit: boolean; ARM: Record<string, string>; KIND: Record<string, string>; quick?: boolean; approver?: boolean }) {
  const [q, setQ] = useState(q0);
  const [n, setN] = useState(PAGE);
  const [only, setOnly] = useState(false);
  const idx = useMemo(() => rows.map((r) => norm([r.name, r.code ?? "", ...r.barcodes, ...r.tags.map((t) => "#" + t), r.family].join(" "))), [rows]);
  const L = useMemo(() => {
    const ws = norm(q).split(" ").filter(Boolean);
    const hit = rows.filter((r, i) => (!only || r.bought) && ws.every((w) => idx[i].includes(w)));
    // وانت بتدوّر: اللي اتشرى من مورد قبل كده بيطلع الأول
    return ws.length ? [...hit.filter((r) => r.bought), ...hit.filter((r) => !r.bought)] : hit;
  }, [rows, idx, q, only]);
  return (
    <>
      <div className="card row" style={{ alignItems: "end" }}>
        <label className="fld" style={{ flex: 1 }}>دوّر (اسم أو كود أو باركود أو #هاشتاج)
          <input value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }} placeholder="اكتب واضغط Enter للبحث في كل الأصناف" autoComplete="off"
            onKeyDown={(e) => { if (e.key === "Enter") { const u = new URL(location.href); if (q.trim()) u.searchParams.set("q", q.trim()); else u.searchParams.delete("q"); location.href = u.toString(); } }} />
          {capped && <span className="muted" style={{ fontSize: 12 }}>معروض أول {rows.length} صنف فقط — اكتب اسماً أو باركود واضغط Enter للبحث في الكل</span>}
        </label>
        <button type="button" className={only ? "btn pri" : "btn"} onClick={() => { setOnly(!only); setN(PAGE); }}>تم شراؤه من قبل ({rows.filter((r) => r.bought).length})</button>
        <span className="muted" style={{ paddingBottom: 8 }}>{L.length} صنف</span>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>الصنف</th><th>الكود · الباركود</th><th>الرصيد · أطباق</th><th>الذراع</th><th>النوع</th><th>العائلة</th><th>هاشتاجز</th><th>أيقونة · كود الميزان · الصلاحية</th></tr></thead>
          <tbody>
            {L.slice(0, n).map((i) => (
              <tr key={i.id}><td>{quick ? <QuickName r={i} approver={approver} /> : <>{i.icon} <Link href={`/items/${i.id}`}><b>{i.name}</b></Link></>}{i.demo && <span className="muted" style={{ fontSize: 11 }}> · تجربة</span>} <span className="muted" style={{ fontSize: 12 }}>{i.unit}</span>{!i.photo && <span className="muted" style={{ fontSize: 11 }}> · ليس له صورة</span>}{i.bought && <span className="muted" style={{ fontSize: 11 }}> · تم شراؤه من قبل</span>}</td>
                <td className="num" dir="ltr" style={{ fontSize: 12.5, textAlign: "start" }}>{i.code ? <b>{i.code}</b> : <span className="muted">—</span>}{i.barcodes.length ? <div className="muted">{i.barcodes.join(" · ")}</div> : null}</td>
                <td className="num"><Link href={`/items/${i.id}`}>{Math.round(i.qty * 100) / 100}{i.boxes ? ` · ${i.boxes} طبق` : ""}</Link></td><td>{ARM[i.arm] ?? i.arm}</td><td>{KIND[i.kind] ?? i.kind}</td><td>{i.family}</td><td className="muted">{i.tags.map((t) => "#" + t).join(" ")}</td>
                <td>{edit ? (
                  <form action={updateItem} className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={i.id} />
                    <input name="icon" defaultValue={i.icon ?? ""} placeholder="🛒" title="أيقونة الصنف في التطبيق" style={{ width: 46, height: 34, textAlign: "center" }} />
                    <input name="scale_plu" defaultValue={i.plu ?? ""} placeholder="PLU" inputMode="numeric" dir="ltr" style={{ width: 80, height: 34 }} />
                    <input name="shelf_days" defaultValue={i.shelf ?? ""} placeholder="أيام" inputMode="numeric" style={{ width: 60, height: 34 }} />
                    <button className="btn" style={{ height: 34 }}>حفظ</button>
                  </form>) : <span className="num">{i.plu ?? "—"} · {i.shelf ?? "—"} يوم</span>}</td></tr>
            ))}
            {!L.length && <tr><td colSpan={8} className="muted">{q ? "لا يوجد صنف بهذه الحروف" : "لا توجد أصناف بعد"}</td></tr>}
          </tbody>
        </table>
        {L.length > n && <div style={{ textAlign: "center", marginTop: 10 }}><button className="btn" onClick={() => setN(n + PAGE)}>عرض المزيد ({L.length - n} أخرى)</button></div>}
      </div>
    </>
  );
}
