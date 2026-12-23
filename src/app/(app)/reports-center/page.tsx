import Link from "next/link";
import { getMe, can } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";
import Scopes from "./Scopes";

export const metadata = { title: "مركز التقارير" };
const TABS: [string, string][] = [["branches", "مقارنة الفروع (شهري)"], ["items", "الأكتر والأقل مبيعًا (أسبوعي)"], ["complaints", "الشكاوى والمتكرر"], ["lost", "الطلب المفقود"], ["cold", "رصيد الثلاجات والفريزرات"]];
const f = (n: number) => Number(n || 0).toLocaleString("ar-EG", { maximumFractionDigits: 0 });
const SRC: Record<string, string> = { pos: "الكاشير", cs: "خدمة العملاء", app_search: "بحث التطبيق", app_request: "طلب من التطبيق" };
type Cold = { id: number; loc_name: string; name: string; kind: string; linked: boolean; updated: string | null; items: { item_id: number; name: string; unit: string; qty: number }[] };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tab = sp.t ?? "branches";
  const me = await getMe();
  const sb = await supabaseServer();
  const { data: locsArr } = await sb.rpc("report_locs");
  const myLocs = (locsArr ?? []) as string[];
  const { data: allLocs } = await sb.from("locations").select("id,name").in("id", myLocs.length ? myLocs : ["-"]).order("sort");
  const locName = Object.fromEntries((allLocs ?? []).map((l) => [l.id, l.name])) as Record<string, string>;
  const loc = sp.loc && myLocs.includes(sp.loc) ? sp.loc : null;
  const q = (extra: Record<string, string | null>) => { const u = new URLSearchParams(); u.set("t", tab); if (loc) u.set("loc", loc); for (const [k, v] of Object.entries(extra)) { if (v) u.set(k, v); else u.delete(k); } return `/reports-center?${u}`; };

  if (!myLocs.length) return <div className="card">مركز التقارير محتاج صلاحية «مركز التقارير» وفرع متحدد لك.</div>;

  let body: React.ReactNode = null;
  if (tab === "branches") {
    const { data, error } = await sb.rpc("rep_branches_monthly", { p_months: Number(sp.m) || 6 });
    if (error) body = <div className="badmsg">{error.message}</div>;
    else {
      const d = data as { locs: { id: string; name: string }[]; rows: { m: string; loc: string; pos: number; pos_n: number; app: number; app_n: number }[] };
      const months = [...new Set(d.rows.map((r) => r.m))].sort().reverse();
      const cell = (m: string, l: string) => d.rows.find((r) => r.m === m && r.loc === l);
      body = (
        <div className="card" style={{ overflowX: "auto" }}>
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>{[3, 6, 12].map((n) => <Link key={n} className={`btn ${Number(sp.m || 6) === n ? "pri" : ""}`} href={q({ m: String(n) })}>{n} شهور</Link>)}</div>
          <table><thead><tr><th>الشهر</th>{d.locs.map((l) => <th key={l.id}>{l.name}</th>)}<th>الإجمالي</th></tr></thead><tbody>
            {months.map((m) => {
              const tot = d.locs.reduce((s, l) => s + Number(cell(m, l.id)?.pos ?? 0) + Number(cell(m, l.id)?.app ?? 0), 0);
              const best = Math.max(...d.locs.map((l) => Number(cell(m, l.id)?.pos ?? 0) + Number(cell(m, l.id)?.app ?? 0)));
              return <tr key={m}><td className="num">{m}</td>{d.locs.map((l) => { const c = cell(m, l.id); const v = Number(c?.pos ?? 0) + Number(c?.app ?? 0); return (
                <td key={l.id} className="num" style={{ fontWeight: v === best && v > 0 ? 800 : 400 }}>{f(v)}<div className="muted" style={{ fontSize: 11.5 }}>كاشير {f(c?.pos ?? 0)} ({c?.pos_n ?? 0}) · تطبيق {f(c?.app ?? 0)} ({c?.app_n ?? 0})</div></td>); })}
                <td className="num"><b>{f(tot)}</b></td></tr>;
            })}
            {!months.length && <tr><td colSpan={d.locs.length + 2} className="muted">مفيش مبيعات في الفترة دي</td></tr>}
          </tbody></table>
        </div>
      );
    }
  } else if (tab === "items") {
    const { data, error } = await sb.rpc("rep_items_week", { p_from: sp.d || null, p_loc: loc });
    if (error) body = <div className="badmsg">{error.message}</div>;
    else {
      const d = data as { from: string; to: string; sold_items: number; total: number; top: { item_id: number; name: string; unit: string; qty: number; v: number }[]; bottom: { item_id: number; name: string; unit: string; qty: number; v: number }[] };
      const prev = new Date(d.from + "T12:00:00"); prev.setDate(prev.getDate() - 7);
      const next = new Date(d.from + "T12:00:00"); next.setDate(next.getDate() + 7);
      const T = ({ t, rows }: { t: string; rows: typeof d.top }) => (
        <div className="card" style={{ flex: "1 1 340px" }}><h2>{t}</h2><table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>المبيعات</th></tr></thead><tbody>
          {rows.map((r, i) => <tr key={r.item_id}><td className="num">{i + 1}</td><td>{r.name}</td><td className="num">{r.qty} {r.unit}</td><td className="num">{f(r.v)}</td></tr>)}
          {!rows.length && <tr><td colSpan={4} className="muted">مفيش مبيعات</td></tr>}</tbody></table></div>);
      body = (
        <>
          <div className="card row" style={{ gap: 8, alignItems: "center" }}>
            <Link className="btn" href={q({ d: prev.toISOString().slice(0, 10) })}>→ الأسبوع اللي فات</Link>
            <b>من {d.from} لـ {d.to}</b>
            <Link className="btn" href={q({ d: next.toISOString().slice(0, 10) })}>الأسبوع الجاي ←</Link>
            <span className="muted">· {d.sold_items} صنف اتباع · {f(d.total)} ج</span>
          </div>
          <div className="row" style={{ alignItems: "flex-start", gap: 12 }}><T t="🔝 الأكتر مبيعًا" rows={d.top} /><T t="🔻 الأقل مبيعًا (من اللي اتباعوا)" rows={d.bottom} /></div>
        </>
      );
    }
  } else if (tab === "complaints") {
    const { data, error } = await sb.rpc("rep_complaints", { p_from: sp.from || null, p_to: sp.to || null, p_loc: loc });
    if (error) body = <div className="badmsg">{error.message}</div>;
    else {
      const d = data as { from: string; to: string; total: number; open: number; by_reason: { k: string; n: number }[]; by_branch: { k: string; n: number }[]; repeat_customers: { k: string; phone: string; n: number; reasons: string }[]; repeat_items: { k: string; n: number }[]; list: { id: number; at: string; reason: string; details: string; status: string; name: string; phone: string; loc: string }[] };
      const G = ({ t, rows, extra }: { t: string; rows: { k: string; n: number; reasons?: string }[]; extra?: boolean }) => (
        <div className="card" style={{ flex: "1 1 260px" }}><h2>{t}</h2>{rows.map((r) => <div key={r.k} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line)", padding: "5px 0" }}><span>{r.k}{extra && r.reasons ? <span className="muted" style={{ fontSize: 12 }}> · {r.reasons}</span> : null}</span><b>{r.n}</b></div>)}{!rows.length && <div className="muted">مفيش</div>}</div>);
      body = (
        <>
          <div className="card row" style={{ gap: 12 }}><b>من {d.from} لـ {d.to}</b><span>إجمالي {d.total}</span><span style={{ color: d.open ? "var(--bad)" : undefined }}>مفتوح {d.open}</span></div>
          <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
            <G t="🔁 عملاء اشتكوا أكتر من مرة" rows={d.repeat_customers} extra />
            <G t="🔁 أصناف اتشكى منها أكتر من مرة" rows={d.repeat_items} />
            <G t="حسب السبب" rows={d.by_reason} />
            <G t="حسب الفرع" rows={d.by_branch} />
          </div>
          <div className="card"><h2>كل الشكاوى</h2><table><thead><tr><th>التاريخ</th><th>العميل</th><th>الفرع</th><th>السبب</th><th>التفاصيل</th><th>الحالة</th></tr></thead><tbody>
            {d.list.map((c) => <tr key={c.id}><td className="num">{new Date(c.at).toLocaleDateString("ar-EG")}</td><td>{c.name ?? "—"} <span className="muted num">{c.phone}</span></td><td>{c.loc ?? "—"}</td><td>{c.reason}</td><td className="muted">{c.details}</td><td>{c.status}</td></tr>)}
            {!d.list.length && <tr><td colSpan={6} className="muted">مفيش شكاوى</td></tr>}</tbody></table></div>
        </>
      );
    }
  } else if (tab === "lost") {
    const { data, error } = await sb.rpc("rep_lost_demand", { p_from: sp.from || null, p_to: sp.to || null, p_loc: loc });
    if (error) body = <div className="badmsg">{error.message}</div>;
    else {
      const d = data as { from: string; to: string; total: number; by_source: Record<string, number>; top: { text: string; n: number; qty: number | null; sources: string; branches: string; item: string | null; last: string }[] };
      body = (
        <>
          <div className="card row" style={{ gap: 12 }}><b>من {d.from} لـ {d.to}</b><span>إجمالي {d.total} طلب</span>{Object.entries(d.by_source).map(([k, v]) => <span key={k} className="muted">{SRC[k] ?? k}: {v}</span>)}</div>
          <div className="card"><h2>أكتر حاجات العملاء طلبوها ومش عندنا</h2><table><thead><tr><th>#</th><th>الطلب</th><th>مرات</th><th>كمية</th><th>منين</th><th>الفروع</th><th>آخر مرة</th></tr></thead><tbody>
            {d.top.map((r, i) => <tr key={r.text + i}><td className="num">{i + 1}</td><td><b>{r.text}</b>{r.item && <div className="muted" style={{ fontSize: 12 }}>صنف موجود عندنا وخلص</div>}</td><td className="num"><b>{r.n}</b></td><td className="num">{r.qty ?? "—"}</td>
              <td>{r.sources.split(",").map((s) => SRC[s] ?? s).join("، ")}</td><td>{r.branches}</td><td className="num">{new Date(r.last).toLocaleDateString("ar-EG")}</td></tr>)}
            {!d.top.length && <tr><td colSpan={7} className="muted">لسه مفيش طلبات مفقودة متسجّلة — بتتسجّل من زرار «📝 طلب مفقود» في الكاشير وخدمة العملاء، ومن البحث في تطبيق العملاء</td></tr>}</tbody></table></div>
        </>
      );
    }
  } else if (tab === "cold") {
    const { data, error } = await sb.rpc("cold_report", { p_loc: loc });
    const units = ((data ?? []) as Cold[]);
    body = error ? <div className="badmsg">{error.message}</div> : (
      <>
        {units.map((u) => <div key={u.id} className="card"><h2>{u.kind === "freezer" ? "🧊" : "❄️"} {u.name} <span className="muted" style={{ fontSize: 13 }}>· {u.loc_name} · {u.linked ? "من حركة المخزون" : `آخر عدّ ${u.updated ? new Date(u.updated).toLocaleString("ar-EG") : "—"}`}</span></h2>
          <table><thead><tr><th>الصنف</th><th>الكمية</th></tr></thead><tbody>{u.items.map((r) => <tr key={r.item_id}><td>{r.name}</td><td className="num">{r.qty} {r.unit}</td></tr>)}{!u.items.length && <tr><td colSpan={2} className="muted">فاضية</td></tr>}</tbody></table></div>)}
        {!units.length && <div className="card muted">مفيش ثلاجات متسجّلة — تتضاف من «الثلاجات والفريزرات» في المخزون</div>}
        <Link className="btn" href="/stock/cold">إدارة الثلاجات وعدّها ←</Link>
      </>
    );
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="row" style={{ alignItems: "center", gap: 10 }}>
        <h1 style={{ margin: 0, flex: 1 }}>مركز التقارير</h1>
        {tab !== "branches" && myLocs.length > 1 && (
          <div className="row" style={{ gap: 6 }}>
            <Link className={`btn ${!loc ? "pri" : ""}`} href={q({ loc: null })}>كل فروعي</Link>
            {myLocs.map((l) => <Link key={l} className={`btn ${loc === l ? "pri" : ""}`} href={`/reports-center?t=${tab}&loc=${l}`}>{locName[l] ?? l}</Link>)}
          </div>
        )}
      </div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>{TABS.map(([k, t]) => <Link key={k} className={`btn ${tab === k ? "pri" : ""}`} href={`/reports-center?t=${k}${loc ? `&loc=${loc}` : ""}`}>{t}</Link>)}</div>
      {body}
      {me?.isOwner && <Scopes />}
      {!can(me, "reports.all") && !me?.isOwner && <div className="muted" style={{ fontSize: 12.5 }}>بتشوف: {myLocs.map((l) => locName[l] ?? l).join("، ")}</div>}
    </div>
  );
}
