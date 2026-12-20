import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import Upload from "./Upload";
import Grid, { type Row } from "./Grid";
import { addMarketProduct, addMarketStore } from "./actions";

const PER = 200;

/** مقارنة الأسعار: أصنافنا وأصناف ملف ياسمين، سعرنا على التطبيق جنب آخر سعر لكل ماركت */
export default async function Compare({ searchParams }: { searchParams: Promise<{ q?: string; only?: string; d?: string; p?: string; ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  if (!(canSee(me, "prices.compare") || canSee(me, "prices.edit"))) redirect("/");
  const q = (sp.q ?? "").trim(), only = sp.only === "ours" || sp.only === "missing" ? sp.only : null;
  const page = Math.max(1, Number(sp.p) || 1);
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("market_compare", { p_q: q || null, p_only: only, p_day: sp.d || null, p_offset: (page - 1) * PER, p_limit: PER });
  if (error) return <div className="badmsg">{error.message}</div>;
  const d = data as { day: string; stores: string[]; days: string[]; total: number; ours: number; rows: Row[] };
  const pages = Math.max(1, Math.ceil(d.total / PER));
  const href = (o: Record<string, string | null>) => {
    const u = new URLSearchParams(); const cur: Record<string, string | null> = { q: q || null, only, d: sp.d || null, ...o };
    Object.entries(cur).forEach(([k, v]) => { if (v) u.set(k, v); });
    return `/prices/compare?${u.toString()}`;
  };
  const up = can(me, "prices.compare") || can(me, "prices.edit");
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  return (
    <>
      <div className="top"><h1>مقارنة الأسعار</h1><Link className="btn" href="/prices">الأسعار</Link></div>
      {sp.ok && <div className="okmsg" style={{ marginBottom: 8 }}>{sp.ok}</div>}
      {sp.err && <div className="badmsg" style={{ marginBottom: 8 }}>{sp.err}</div>}
      {up && (
        <details className="card">
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>➕ صنف أو ماركت جديد</summary>
          <form action={addMarketProduct} className="row" style={{ alignItems: "end", marginTop: 8 }}>
            <label className="fld">الباركود<input name="barcode" required dir="ltr" style={{ width: 150 }} /></label>
            <label className="fld" style={{ flex: 1, minWidth: 200 }}>الصنف (لو عندنا بيتملى لوحده)<input name="name" /></label>
            <label className="fld">الوحدة<input name="unit" style={{ width: 90 }} /></label>
            <button className="btn pri">ضيف الصنف</button>
          </form>
          <form action={addMarketStore} className="row" style={{ alignItems: "end", marginTop: 8 }}>
            <label className="fld">ماركت جديد<input name="name" required style={{ width: 180 }} /></label>
            <button className="btn">ضيف الماركت</button>
          </form>
          <div style={{ marginTop: 10 }}><Upload /></div>
        </details>
      )}
      <form className="card row" style={{ alignItems: "end" }}>
        <label className="fld" style={{ flex: 1, minWidth: 200 }}>دوّر (اسم أو باركود)<input name="q" defaultValue={q} /></label>
        <label className="fld">الأصناف<select name="only" defaultValue={only ?? ""}><option value="">الكل</option><option value="ours">اللي عندنا بس</option><option value="missing">مش عندنا</option></select></label>
        <label className="fld">أسعار يوم<select name="d" defaultValue={sp.d ?? ""}><option value="">آخر أسعار</option>{d.days.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <button className="btn pri">اعرض</button>
      </form>
      <div className="muted" style={{ fontSize: 13, margin: "-4px 0 8px" }}>
        {d.total} صنف ({d.ours} عندنا و{d.total - d.ours} مش عندنا). اكتب سعر الماركت في خانته واضغط Enter أو انقل للخانة اللي بعدها: بيتحفظ بتاريخ النهارده. <b style={{ color: "#94a3b8" }}>الرمادي</b> = سعر قديم لسه ما اتحدّثش النهارده (لو زي ما هو اضغط «✓ نفس الأسعار»)، <b style={{ color: "#15803d" }}>الأخضر</b> = أرخص سعر في السوق، و«بيراسلان» = سعرنا على التطبيق دلوقتي.
      </div>
      <Grid rows={d.rows} stores={d.stores} today={today} edit={up && !sp.d} />
      {pages > 1 && <div className="row" style={{ marginTop: 8 }}>{Array.from({ length: pages }, (_, i) => i + 1).map((n) => <Link key={n} href={href({ p: String(n) })} className={`btn${n === page ? " pri" : ""}`}>{n}</Link>)}</div>}
    </>
  );
}
