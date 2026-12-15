"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";

type Br = { loc: string; name: string; pos: number; n: number; online: number; last_at: string | null };
type L = {
  at: string; see: Record<string, boolean>;
  sales?: { total: number; n: number; last_hour: number; online: number; by_branch: Br[]; hours: { h: number; v: number }[]; recent: { no: number; at: string; total: number; branch: string; cashier: string | null; pay: string }[]; orders: Record<string, number> | null };
  prod?: { boxes: number; kg: number; last_at: string | null; running: number; by_item: { name: string; n: number; kg: number }[] };
  money?: { drawers: { branch: string; cashier: string | null; since: string; cash: number }[]; expenses: number; expenses_pending: number; electronic: number; credit: number; voids: number };
  stock?: { waste: number; transit: number; received: number };
  people?: { came: number; now_in: number };
};
const m = (n: number) => Math.round(Number(n)).toLocaleString("en-US");
const tm = (s: string | null) => (s ? new Date(s).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit" }) : "—");
const ago = (s: string | null) => { if (!s) return "لا يوجد بيع اليوم"; const n = Math.round((Date.now() - new Date(s).getTime()) / 60000); return n < 1 ? "الآن" : n < 60 ? `منذ ${n} دقيقة` : `منذ ${Math.round(n / 60)} ساعة`; };
const OST: Record<string, string> = { new: "جديد", accepted: "تم القبول", preparing: "قيد التجهيز", ready: "جاهز", out: "مع الطيار", delivered: "تم التسليم", cancelled: "ملغي" };

export default function Live() {
  const [d, setD] = useState<L | null>(null);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState(false);
  const last = useRef<number>(0);
  useEffect(() => {
    const sb = supabaseBrowser();
    let stop = false;
    const tick = async () => {
      const { data, error } = await sb.rpc("live_board");
      if (stop) return;
      if (error) return setErr(error.message);
      const x = data as L; setErr("");
      if (last.current && (x.sales?.n ?? 0) > last.current) { setFlash(true); setTimeout(() => setFlash(false), 2500); }
      last.current = x.sales?.n ?? 0; setD(x);
    };
    tick();
    const iv = setInterval(() => { if (!document.hidden) tick(); }, 15000);
    return () => { stop = true; clearInterval(iv); };
  }, []);

  const K = ({ t, v, s, href, warn }: { t: string; v: string; s?: string; href?: string; warn?: boolean }) => {
    const c = <><span>{t}</span><b className="num">{v}</b>{s && <small>{s}</small>}</>;
    return href ? <Link href={href} className={`kpi${warn ? " hl" : ""}`}>{c}</Link> : <div className={`kpi${warn ? " hl" : ""}`}>{c}</div>;
  };
  const maxH = Math.max(1, ...(d?.sales?.hours ?? []).map((x) => Number(x.v)));

  return (
    <>
      <div className="top"><h1>لايف <span className="live-dot" /> </h1><span className="muted">{d ? `آخر تحديث ${tm(d.at)} · كل ١٥ ثانية` : "جارٍ التحميل…"}</span></div>
      {err && <div className="badmsg">{err}</div>}

      {d?.sales && (
        <>
          <h2 className="sec">المبيعات</h2>
          <div className="kpis">
            <K t="مبيعات اليوم (كاشير + أونلاين)" v={`${m(d.sales.total + d.sales.online)} ج`} s={`${d.sales.n} فاتورة · أونلاين ${m(d.sales.online)}`} href="/sales" warn={flash} />
            <K t="آخر ساعة" v={`${m(d.sales.last_hour)} ج`} />
            <K t="متوسط الفاتورة" v={`${d.sales.n ? m(d.sales.total / d.sales.n) : 0} ج`} />
            {Object.entries(d.sales.orders ?? {}).filter(([k]) => !["delivered", "cancelled"].includes(k)).map(([k, n]) => <K key={k} t={`أونلاين: ${OST[k] ?? k}`} v={String(n)} href="/orders" warn={k === "new"} />)}
          </div>
          <div className="live-grid">
            <div className="card">
              <h2>الفروع الآن</h2>
              <table><thead><tr><th>الفرع</th><th>كاشير</th><th>فواتير</th><th>أونلاين</th><th>آخر بيع</th></tr></thead>
                <tbody>{d.sales.by_branch.map((b) => (
                  <tr key={b.loc}><td><Link href={`/branches/${b.loc}`}><b>{b.name}</b></Link></td><td className="num">{m(b.pos)}</td><td className="num">{b.n}</td><td className="num">{m(b.online)}</td>
                    <td className="muted" style={{ fontSize: 12.5 }}>{ago(b.last_at)}</td></tr>))}</tbody></table>
              <h2 style={{ marginTop: 14 }}>بالساعة</h2>
              <div className="live-hours">
                {Array.from({ length: 24 }, (_, h) => h).filter((h) => h >= 7 || d.sales!.hours.some((x) => x.h === h)).map((h) => {
                  const v = d.sales!.hours.find((x) => x.h === h)?.v ?? 0;
                  return <div key={h} title={`${h}:00 — ${m(v)} ج`}><i style={{ height: `${Math.max(2, (Number(v) / maxH) * 100)}%` }} /><span>{h}</span></div>;
                })}
              </div>
            </div>
            <div className="card">
              <h2>آخر الفواتير</h2>
              <table><tbody>{d.sales.recent.map((r) => (
                <tr key={r.no}><td className="muted" style={{ fontSize: 12.5 }}>{tm(r.at)}</td><td>{r.branch}<div className="muted" style={{ fontSize: 11.5 }}>{r.cashier}</div></td><td><span className="pill">{r.pay}</span></td><td className="num"><b>{m(r.total)}</b></td></tr>))}
                {!d.sales.recent.length && <tr><td className="muted">لا توجد فواتير اليوم بعد</td></tr>}</tbody></table>
            </div>
          </div>
        </>
      )}

      {d?.money && (
        <>
          <h2 className="sec">الفلوس</h2>
          <div className="kpis">
            <K t="كاش في الأدراج الآن" v={`${m(d.money.drawers.reduce((a, x) => a + Number(x.cash), 0))} ج`} s={`${d.money.drawers.length} وردية مفتوحة`} href="/shifts" />
            <K t="إلكتروني اليوم" v={`${m(d.money.electronic)} ج`} />
            <K t="آجل اليوم" v={`${m(d.money.credit)} ج`} href="/credit" />
            <K t="مصروفات اليوم" v={`${m(d.money.expenses)} ج`} s={d.money.expenses_pending ? `${d.money.expenses_pending} في انتظار الموافقة` : undefined} href="/accounts/expenses" warn={d.money.expenses_pending > 0} />
            <K t="فواتير ملغاة اليوم" v={String(d.money.voids)} href="/cancellations" warn={d.money.voids > 0} />
          </div>
          {d.money.drawers.length > 0 && (
            <div className="card"><table><thead><tr><th>الفرع</th><th>الكاشير</th><th>مفتوحة من</th><th>المتوقع في الدرج</th></tr></thead>
              <tbody>{d.money.drawers.map((x, i) => {
                const old = Date.now() - new Date(x.since).getTime() > 20 * 3600e3;
                return <tr key={i}><td>{x.branch}</td><td>{x.cashier}</td><td style={{ color: old ? "var(--bad)" : undefined }}>{new Date(x.since).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" })}{old ? " ⚠️ قديمة" : ""}</td><td className="num"><b>{m(x.cash)} ج</b></td></tr>;
              })}</tbody></table></div>
          )}
        </>
      )}

      {d?.prod && (
        <>
          <h2 className="sec">الإنتاج</h2>
          <div className="kpis">
            <K t="علب تم تغليفها اليوم" v={String(d.prod.boxes)} s={`${d.prod.kg} كجم · آخر علبة ${tm(d.prod.last_at)}`} href="/pack" />
            <K t="أوامر إنتاج جارية" v={String(d.prod.running)} href="/production" />
          </div>
          {d.prod.by_item.length > 0 && <div className="card"><table><thead><tr><th>المنتج</th><th>علب</th><th>كجم</th></tr></thead><tbody>{d.prod.by_item.map((x) => <tr key={x.name}><td>{x.name}</td><td className="num">{x.n}</td><td className="num">{x.kg}</td></tr>)}</tbody></table></div>}
        </>
      )}

      {(d?.stock || d?.people) && (
        <>
          <h2 className="sec">المخزون والناس</h2>
          <div className="kpis">
            {d.stock && <K t="هالك اليوم (بالتكلفة)" v={`${m(d.stock.waste)} ج`} href="/stock/dispose" warn={d.stock.waste > 0} />}
            {d.stock && <K t="تحويلات في الطريق" v={String(d.stock.transit)} href="/transfers" />}
            {d.stock && <K t="استلامات اليوم" v={String(d.stock.received)} href="/purchasing" />}
            {d.people && <K t="موجودين الآن" v={String(d.people.now_in)} s={`${d.people.came} سجّلوا حضور اليوم`} href="/hr" />}
          </div>
        </>
      )}
      {d && !Object.values(d.see).some(Boolean) && <div className="card muted">لا توجد أرقام ضمن صلاحياتك.</div>}
    </>
  );
}
