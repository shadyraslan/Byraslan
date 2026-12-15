"use client";
import { useEffect, useState } from "react";

/* شاشة العميل: نافذة تانية على نفس جهاز الكاشير (شاشة متلفّة ناحية العميل).
   الكاشير بيبعت الفاتورة الحالية على BroadcastChannel «pos-display» مع كل تغيير. */
type Msg = { loc: string; lines: { name: string; qty: number; unit: string; total: number; gift?: boolean }[]; sub: number; saved: number; total: number; customer: string | null; done?: { total: number; change: number } | null };
const f2 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Display() {
  const [m, setM] = useState<Msg | null>(null);
  useEffect(() => {
    const ch = new BroadcastChannel("pos-display");
    ch.onmessage = (e) => setM(e.data as Msg);
    ch.postMessage({ hello: true });
    return () => ch.close();
  }, []);
  const empty = !m || (!m.lines.length && !m.done);
  return (
    <div dir="rtl" style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)", background: "#0d0d0d", color: "#fff", fontFamily: "inherit" }}>
      <section style={{ background: "#fff", color: "#0d0d0d", padding: "28px 30px", display: "flex", flexDirection: "column", gap: 10 }}>
        <b style={{ fontSize: 24 }}>{m?.customer ? `أهلاً يا ${m.customer}` : "أهلاً بك"}</b>
        <div style={{ flex: 1, overflow: "auto" }}>
          {m?.lines.map((l, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid #eee", fontSize: 20 }}>
              <span>{l.name} <span style={{ color: "#777", fontSize: 16 }}>{l.qty} {l.unit}</span>{l.gift ? " 🎁" : ""}</span><b>{f2(l.total)}</b>
            </div>
          ))}
          {empty && <div style={{ color: "#777", fontSize: 20, paddingTop: 30 }}>الأصناف تظهر هنا أثناء مسحها</div>}
        </div>
        {m && (m.lines.length > 0 || m.done) && (
          <div style={{ background: "#0d0d0d", color: "#fff", borderRadius: 18, padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div><div style={{ color: "#bbb" }}>{m.done ? "تم الدفع — شكراً لك" : "المطلوب"}</div><div style={{ fontSize: 46, fontWeight: 800, color: "#f5c800" }}>{f2(m.done ? m.done.total : m.total)} ج</div></div>
            {m.done && m.done.change > 0 ? <div style={{ textAlign: "left" }}><div style={{ color: "#bbb" }}>الباقي ليك</div><div style={{ fontSize: 28, fontWeight: 800 }}>{f2(m.done.change)} ج</div></div>
              : m.saved > 0 ? <div style={{ textAlign: "left" }}><div style={{ color: "#bbb" }}>وفّرت</div><div style={{ fontSize: 28, fontWeight: 800 }}>{f2(m.saved)} ج</div></div> : null}
          </div>
        )}
      </section>
      <section style={{ padding: "28px 30px", display: "flex", flexDirection: "column", gap: 18 }}>
        <img src="/logo.png" alt="" style={{ width: 150 }} />
        <div style={{ fontWeight: 800, fontSize: 22, color: "#f5c800" }}>{m?.loc ? `فرع ${m.loc}` : ""}</div>
        <div style={{ padding: 18, borderRadius: 18, background: "#1c1c1c", fontSize: 18, lineHeight: 1.7 }}>
          <b>نزّل تطبيق روستوز واكسب نقاط</b>
          <div style={{ color: "#bbb", fontSize: 15 }}>افتح «نقاطي» في التطبيق وأعطِ الكاشير الكود — هذه الفاتورة ستمنحك نقاطاً.</div>
        </div>
        <div style={{ marginTop: "auto", color: "#777", fontSize: 13 }}>تأكد من الوزن والسعر قبل الدفع.</div>
      </section>
    </div>
  );
}
