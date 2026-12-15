import Link from "next/link";
import { quickOrder } from "../../production/actions";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";

type R = { item_id: number; name: string; unit: string; kind: string; arm: string; loc: string; loc_name: string; loc_type: string; min: number; make: number | null; qty: number; short: number; auto_order: number | null; cover?: { spare: number; need: number; factory_short: boolean } | null };

/** النواقص: كل صنف نزل عن الحد الأدنى في مكان — مع الاقتراح: أمر إنتاج (المصنع) أو تحويل (الفروع) أو أمر توريد (خامات وسوبر ماركت) */
export default async function Low({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "stock.view") && !canSee(me, "prod.orders")) redirect("/dashboard");
  const sb = await supabaseServer();
  const { data } = await sb.rpc("stock_low", { p_loc: null });
  const L = (data ?? []) as R[];
  const r3 = (n: number) => Math.round(Number(n) * 1000) / 1000;
  const act = (r: R) => {
    if (r.cover && !r.cover.factory_short && r.cover.spare > 0 && r.cover.spare >= r.cover.need) return <span style={{ color: "var(--good)", fontWeight: 700 }}>✓ المصنع مغطّي ({r3(r.cover.spare)} {r.unit}) — ستُحمَّل على العربية القادمة</span>;
    if (r.auto_order) return <Link className="btn" href="/production">أمر إنتاج #{r.auto_order} شغال</Link>;
    if (r.make && r.kind === "product" && r.arm !== "market") return can(me, "prod.orders") ? <form action={quickOrder}><input type="hidden" name="item" value={r.item_id} /><input type="hidden" name="qty" value={r.make} /><input type="hidden" name="back" value="/stock/low" /><button className="btn pri">اعمل أمر إنتاج {r.make}</button></form> : <span className="muted">أمر إنتاج {r.make}</span>;
    if (r.kind === "product" && r.arm !== "market" && r.loc_type === "factory") return can(me, "prod.orders") ? <form action={quickOrder}><input type="hidden" name="item" value={r.item_id} /><input type="hidden" name="qty" value={Math.ceil(r.short)} /><input type="hidden" name="back" value="/stock/low" /><button className="btn pri">اعمل أمر إنتاج {Math.ceil(r.short)}</button></form> : <span className="muted">أمر إنتاج</span>;
    if (["dark", "shop"].includes(r.loc_type) && r.kind === "product") return <span className="row" style={{ gap: 6 }}><Link className="btn pri" href="/stock/replenish">طلب أوتوماتيك على العربية الجاية</Link>{can(me, "stock.edit") && <Link className="btn" href="/transfers/new">تحويل مستعجل</Link>}</span>;
    if (["dark", "shop"].includes(r.loc_type)) return can(me, "stock.edit") ? <Link className="btn pri" href="/transfers/new">حوّل من المصنع / المخزن</Link> : <span className="muted">تحويل للفرع</span>;
    return can(me, "purchase.edit") ? <Link className="btn pri" href="/purchasing">أمر توريد</Link> : <span className="muted">أمر توريد</span>;
  };
  return (
    <>
      <div className="top"><h1>النواقص {L.length ? `· ${L.length}` : ""}</h1></div>
      {sp.ok && <div className="okmsg">{sp.ok}</div>}{sp.err && <div className="badmsg">{sp.err}</div>}
      <div className="muted" style={{ marginBottom: 10 }}>الحد الأدنى يُحدَّد لكل صنف في كل مكان من صفحة الصنف. منتجات الفروع تُطلب تلقائياً من المصنع («طلبات الفروع التلقائية») وتدخل خطة الإنتاج وقائمة التحميل. وإذا كان للصنف «كمية إنتاج» في صفحته، يُنشأ أمر الإنتاج تلقائياً بهذه الكمية بمجرد الوصول للحد.</div>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الصنف</th><th>المكان</th><th>الرصيد</th><th>الحد الأدنى</th><th>كمية الإنتاج</th><th>الناقص</th><th>الاقتراح</th></tr></thead>
          <tbody>{L.map((r) => (
            <tr key={`${r.item_id}-${r.loc}`}>
              <td><Link href={`/items/${r.item_id}`}><b>{r.name}</b></Link></td>
              <td>{r.loc_name}</td>
              <td className="num">{r3(r.qty)} {r.unit}</td>
              <td className="num">{r3(r.min)}</td>
              <td className="num">{r.make ? r3(r.make) : "—"}</td>
              <td className="num" style={{ color: "var(--bad)", fontWeight: 800 }}>{r3(r.short)}</td>
              <td>{act(r)}</td>
            </tr>))}
            {!L.length && <tr><td colSpan={7} className="muted">لا توجد نواقص — أو لم يضع أحد حداً أدنى للأصناف بعد.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
