import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import Upload from "./Upload";

type Row = { barcode: string; name: string; unit: string | null; item_id: number | null; item_name: string | null; app_min: number | null; app_max: number | null; mk: Record<string, { p: number; d: string }> | null };
const PER = 200;
const f = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** مقارنة الأسعار: أصنافنا وأصناف ملف ياسمين، سعرنا على التطبيق جنب آخر سعر لكل ماركت */
export default async function Compare({ searchParams }: { searchParams: Promise<{ q?: string; only?: string; d?: string; p?: string }> }) {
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
  const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 1, whiteSpace: "nowrap", fontSize: 12.5 };
  return (
    <>
      <div className="top"><h1>مقارنة الأسعار</h1><Link className="btn" href="/prices">الأسعار</Link></div>
      {up && <Upload />}
      <form className="card row" style={{ alignItems: "end" }}>
        <label className="fld" style={{ flex: 1, minWidth: 200 }}>دوّر (اسم أو باركود)<input name="q" defaultValue={q} /></label>
        <label className="fld">الأصناف<select name="only" defaultValue={only ?? ""}><option value="">الكل</option><option value="ours">اللي عندنا بس</option><option value="missing">مش عندنا</option></select></label>
        <label className="fld">أسعار يوم<select name="d" defaultValue={sp.d ?? ""}><option value="">آخر أسعار</option>{d.days.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <button className="btn pri">اعرض</button>
      </form>
      <div className="muted" style={{ fontSize: 13, margin: "-4px 0 8px" }}>
        {d.total} صنف ({d.ours} عندنا و{d.total - d.ours} مش عندنا). كل خانة ماركت = آخر سعر اترفع له. <b style={{ color: "#15803d" }}>الأخضر</b> = أرخص سعر في السوق، و«بيراسلان» = سعرنا على التطبيق دلوقتي.
      </div>
      <div className="card" style={{ overflow: "auto", maxHeight: "75vh", padding: 0 }}>
        <table style={{ fontSize: 13 }}>
          <thead><tr>
            <th style={th}>الباركود</th><th style={{ ...th, minWidth: 220 }}>الصنف</th><th style={th}>الوحدة</th>
            <th style={{ ...th, background: "#F5C800", color: "#121212" }}>بيراسلان</th>
            {d.stores.map((s) => <th key={s} style={th}>{s}</th>)}
            <th style={th}>سعر التكلفة</th><th style={th}>الفرق</th><th style={th}>النسبة</th><th style={th}>الرصيد</th>
          </tr></thead>
          <tbody>{d.rows.map((r) => {
            const mk = r.mk ?? {};
            const vals = d.stores.map((s) => mk[s]?.p).filter((v): v is number => v != null);
            const lo = vals.length ? Math.min(...vals) : null;
            return (
              <tr key={r.barcode}>
                <td className="num" style={{ fontSize: 12 }}>{r.barcode}</td>
                <td>{r.item_id ? <Link href={`/items/${r.item_id}`}>{r.item_name ?? r.name}</Link> : <>{r.name} <span className="muted" style={{ fontSize: 11 }}>· مش عندنا</span></>}</td>
                <td style={{ fontSize: 12 }}>{r.unit ?? ""}</td>
                <td className="num" style={{ fontWeight: 700, background: "color-mix(in srgb,#F5C800 14%,transparent)" }}>{r.app_min == null ? "—" : r.app_min === r.app_max ? f(r.app_min) : `${f(r.app_min)}–${f(r.app_max!)}`}</td>
                {d.stores.map((s) => { const c = mk[s]; return <td key={s} className="num" title={c ? `بتاريخ ${c.d}` : ""} style={c && c.p === lo ? { color: "#15803d", fontWeight: 700 } : undefined}>{c ? f(c.p) : ""}</td>; })}
                <td className="muted">—</td><td className="muted">—</td><td className="muted">—</td><td className="muted">—</td>
              </tr>
            );
          })}
          {!d.rows.length && <tr><td colSpan={8 + d.stores.length} className="muted">مفيش أصناف</td></tr>}</tbody>
        </table>
      </div>
      {pages > 1 && <div className="row" style={{ marginTop: 8 }}>{Array.from({ length: pages }, (_, i) => i + 1).map((n) => <Link key={n} href={href({ p: String(n) })} className={`btn${n === page ? " pri" : ""}`}>{n}</Link>)}</div>}
    </>
  );
}
