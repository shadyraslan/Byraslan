import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import { money } from "@/lib/time";
import Xlsx from "./Xlsx";

type P = { item_id: number; name: string; family: string | null; location_id: string; channel: string; price: number; cost: number; gap: number; gap_pct: number; source: string };
type S = { at: string; kind: string; ref: string; link: string; location_id: string; item_id: number; name: string; qty: number; price: number; cost: number; loss: number };
const CH: Record<string, string> = { app: "التطبيق", direct: "الفرع" };
const m2 = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** بيع تحت التكلفة (طلب المحاسب): الأسعار والعروض اللي أقل من تكلفة الصنف دلوقتي، واللي اتباع فعلاً تحت تكلفته والخسارة */
export default async function BelowCost({ searchParams }: { searchParams: Promise<{ t?: string; loc?: string; min?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!(canSee(me, "acc.view") || canSee(me, "acc.pnl") || canSee(me, "prices.edit") || canSee(me, "promo.approve"))) redirect("/dashboard");
  const sb = await supabaseServer();
  const t = sp.t === "sold" ? "sold" : "now";
  const loc = sp.loc || null, min = Number(sp.min || 0);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  const from = sp.from ?? `${today.slice(0, 7)}-01`, to = sp.to ?? today;
  const q = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ t, loc: loc ?? undefined, min: sp.min, from: sp.from, to: sp.to, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const [{ data: L }, now, sold] = await Promise.all([
    sb.from("locations").select("id,name").order("sort"),
    t === "now" ? sb.rpc("below_cost_prices", { p_loc: loc }) : Promise.resolve({ data: null, error: null }),
    t === "sold" ? sb.rpc("below_cost_sales", { p_from: from, p_to: to, p_loc: loc }) : Promise.resolve({ data: null, error: null }),
  ]);
  const ln = (id: string) => (L ?? []).find((l) => l.id === id)?.name ?? id;
  const err = now.error?.message ?? sold.error?.message;

  // الأسعار: صنف واحد في كارت واحد وتحته الفروع والقنوات
  const P = ((now.data ?? []) as P[]).filter((r) => r.gap_pct >= min);
  const byItem = new Map<number, P[]>();
  P.forEach((r) => byItem.set(r.item_id, [...(byItem.get(r.item_id) ?? []), r]));
  const items = [...byItem.values()].sort((a, b) => Math.max(...b.map((x) => x.gap_pct)) - Math.max(...a.map((x) => x.gap_pct)));
  const offers = P.filter((r) => r.source !== "سعر");
  const S = ((sold.data ?? []) as S[]).sort((a, b) => b.loss - a.loss);
  const loss = S.reduce((a, r) => a + Number(r.loss), 0);

  return (
    <>
      <div className="top">
        <h1>بيع تحت التكلفة</h1>
        {t === "now"
          ? <Xlsx name={`اسعار-تحت-التكلفة-${today}`} rows={P.map((r) => ({ "الصنف": r.name, "القسم": r.family ?? "", "الفرع": ln(r.location_id), "القناة": CH[r.channel] ?? r.channel, "السعر": r.price, "التكلفة": r.cost, "الفرق": r.gap, "الفرق %": r.gap_pct, "النوع": r.source }))} />
          : <Xlsx name={`مبيعات-تحت-التكلفة-${from}-${to}`} rows={S.map((r) => ({ "التاريخ": new Date(r.at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" }), "النوع": r.kind, "المستند": r.ref, "الفرع": ln(r.location_id), "الصنف": r.name, "الكمية": r.qty, "اتباع بـ": r.price, "التكلفة": r.cost, "الخسارة": r.loss }))} />}
      </div>
      <div className="row" style={{ gap: 6, marginBottom: 10 }}>
        <Link className={`btn sm ${t === "now" ? "" : "ghost"}`} href={q({ t: "now" })}>الأسعار والعروض الآن</Link>
        <Link className={`btn sm ${t === "sold" ? "" : "ghost"}`} href={q({ t: "sold" })}>الذي تم بيعه تحت التكلفة</Link>
      </div>
      <form className="card row" style={{ alignItems: "end" }}>
        <input type="hidden" name="t" value={t} />
        <label className="fld">الفرع<select name="loc" defaultValue={loc ?? ""}><option value="">كل الفروع</option>{(L ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        {t === "now"
          ? <label className="fld">الفرق أكتر من<select name="min" defaultValue={String(min)}>{[0, 5, 10, 20, 50].map((v) => <option key={v} value={v}>{v ? `${v}%` : "أي فرق"}</option>)}</select></label>
          : <><label className="fld">من<input type="date" name="from" defaultValue={from} /></label><label className="fld">لحد<input type="date" name="to" defaultValue={to} /></label></>}
        <button className="btn pri">اعرض</button>
      </form>
      {err && <div className="badmsg">{err}</div>}

      {t === "now" && (
        <>
          <div className="kpis">
            <div className={`kpi${items.length ? " hl" : ""}`}><span>أصناف سعرها أقل من تكلفتها</span><b className="num">{items.length}</b><small>{P.length} سعر (فرع × قناة)</small></div>
            <div className="kpi"><span>منها في عروض</span><b className="num">{new Set(offers.map((o) => o.item_id)).size}</b><small>{offers.length} سعر عرض</small></div>
            <div className="kpi"><span>الفرق أكتر من ٢٠٪</span><b className="num">{items.filter((g) => Math.max(...g.map((x) => x.gap_pct)) >= 20).length}</b><small>غالباً التكلفة أو السعر متسجل غلط</small></div>
          </div>
          <div className="card" style={{ padding: 0, marginTop: 12 }}>
            {items.map((g) => {
              const r0 = g[0]; const worst = g.reduce((a, b) => (b.gap_pct > a.gap_pct ? b : a));
              return (
                <div key={r0.item_id} className="bc-row">
                  <div className="bc-main">
                    <div><b>{r0.name}</b> <span className="muted">· {r0.family ?? ""}</span></div>
                    <div className="bc-where">{g.map((r, i) => <span key={i} className={`bc-chip${r.source !== "سعر" ? " off" : ""}`}>{ln(r.location_id)} · {CH[r.channel] ?? r.channel}: <b>{m2(r.price)}</b>{r.source !== "سعر" ? ` · ${r.source}` : ""}</span>)}</div>
                  </div>
                  <div className="bc-amt">
                    <span className="muted">التكلفة <b>{m2(r0.cost)} ج</b></span>
                    <b className="bc-bad">−{m2(worst.gap)} ج ({worst.gap_pct}٪)</b>
                    <span className="row" style={{ gap: 4 }}><Link className="btn sm ghost" href={`/items/${r0.item_id}`}>الصنف</Link><Link className="btn sm ghost" href={`/prices?ch=${worst.channel}`}>الأسعار</Link></span>
                  </div>
                </div>
              );
            })}
            {!items.length && <div className="muted" style={{ padding: 16 }}>لا يوجد صنف سعره أقل من تكلفته 👌</div>}
          </div>
          <div className="note" style={{ marginTop: 10 }}>التكلفة = متوسط تكلفة الصنف الفعلية (تتحدث مع كل استلام من مورد أو إنتاج). الفرق الكبير جداً غالباً معناه أن التكلفة أو السعر مسجّل خطأ، وليس بيعاً بخسارة فعلاً. العروض التي في انتظار الاعتماد ظاهرة هنا أيضاً لمراجعتها قبل تفعيلها.</div>
        </>
      )}

      {t === "sold" && (
        <>
          <div className="kpis">
            <div className={`kpi${loss > 0 ? " hl" : ""}`}><span>الخسارة من البيع تحت التكلفة</span><b className="num">{money(loss)} ج</b><small>{from} ← {to}</small></div>
            <div className="kpi"><span>سطور بيع</span><b className="num">{S.length}</b><small>{new Set(S.map((s) => s.item_id)).size} صنف</small></div>
          </div>
          <div className="card" style={{ overflowX: "auto", marginTop: 12 }}>
            <table>
              <thead><tr><th>التاريخ</th><th>المستند</th><th>الفرع</th><th>الصنف</th><th>الكمية</th><th>تم البيع بـ</th><th>التكلفة</th><th>الخسارة</th></tr></thead>
              <tbody>
                {S.map((r, i) => (
                  <tr key={i}>
                    <td className="num">{new Date(r.at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</td>
                    <td><Link href={r.link}>{r.kind} · {r.ref}</Link></td><td>{ln(r.location_id)}</td><td>{r.name}</td>
                    <td className="num">{m2(r.qty)}</td><td className="num">{m2(r.price)}</td><td className="num">{m2(r.cost)}</td><td className="num bc-bad">{m2(r.loss)}</td>
                  </tr>
                ))}
                {!S.length && <tr><td colSpan={8} className="muted">لا يوجد بيع تحت التكلفة في هذه الفترة 👌</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="note" style={{ marginTop: 10 }}>سعر البيع هنا بعد خصم السطر في الكاشير. خصم الفاتورة كلها والهدايا غير محسوبين هنا (الهدايا في «مصروفات العروض والهدايا»).</div>
        </>
      )}
      <style>{`
        .bc-row{display:flex;gap:12px;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--line)}
        .bc-row:last-child{border-bottom:0}.bc-main{flex:1;min-width:0}
        .bc-where{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
        .bc-chip{font-size:12px;background:var(--sunk);border-radius:999px;padding:2px 9px}.bc-chip.off{background:#fde7ef}
        .bc-amt{display:grid;justify-items:end;align-content:start;gap:4px;white-space:nowrap}
        .bc-bad{color:var(--bad,#dc2626)}
        @media (max-width:640px){.bc-row{flex-direction:column}.bc-amt{justify-items:start}}
      `}</style>
    </>
  );
}
