import { fetchAll } from "@/lib/fetchAll";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee, scopeLocs } from "@/lib/perms";

type Row = { item_id: number; item_name: string; unit: string; location_id: string; location_name: string; qty: number; boxes: number };

export default async function Stock({ searchParams }: { searchParams: Promise<{ loc?: string; m?: string }> }) {
  const { loc = "", m = "" } = await searchParams;
  const me = await getMe();
  if (!canSee(me, "stock.view")) redirect("/dashboard");
  const sb = await supabaseServer();
  const [{ data: rows }, { data: locs }, { data: itemsRaw }] = await Promise.all([
    fetchAll((a, b) => sb.from("stock_by_location").select("*").order("item_id").order("location_id").range(a, b)),
    scopeLocs(sb.from("locations").select("id,name,type").eq("active", true).neq("type", "section").order("sort"), me),
    fetchAll((a, b) => sb.from("items").select("id,arm,partner_only").order("id").range(a, b)),
  ]);
  // فلتر السوبر ماركت: بتاعنا (أصناف السوبر ماركت في فروعنا) أو الشريك (اللي في مكان الشريك)
  const IT = new Map(((itemsRaw ?? []) as { id: number; arm: string; partner_only: boolean }[]).map((i) => [Number(i.id), i]));
  const LT = new Map((locs ?? []).map((l) => [l.id as string, l.type as string]));
  const R = ((rows ?? []) as unknown as Row[]).filter((r) => Math.abs(Number(r.qty)) > 0.0005 || Number(r.boxes) > 0)
    .filter((r) => !m || (IT.get(Number(r.item_id))?.arm === "market" && (m === "partner" ? LT.get(r.location_id) === "partner" : LT.get(r.location_id) !== "partner")));
  const L = (locs ?? []).filter((l) => (!loc || l.id === loc) && (!m || (m === "partner" ? l.type === "partner" : ["dark", "shop", "warehouse"].includes(l.type as string))));
  const items = [...new Map(R.map((r) => [r.item_id, r])).values()].sort((a, b) => a.item_name.localeCompare(b.item_name, "ar"));
  // الصنف اللي بيتعبّى في أطباق (ليه علب في أي مكان) بيتعرض بعدد الأطباق، والكيلو تحته
  const boxed = new Set(R.filter((r) => Number(r.boxes) > 0).map((r) => r.item_id));
  const cell = (item: number, l: string) => R.find((r) => r.item_id === item && r.location_id === l);
  return (
    <>
      <div className="top"><h1>المخزون</h1>
        <div className="row">
          {can(me, "stock.edit") && <Link className="btn pri" href="/transfers/new" style={{ display: "inline-grid", placeItems: "center" }}>+ تحويل بالمسح</Link>}
          {(can(me, "stock.count") || can(me, "stock.adjust")) && <Link className="btn" href="/stock/count" style={{ display: "inline-grid", placeItems: "center" }}>الجرد</Link>}
          <Link className="btn" href="/transfers" style={{ display: "inline-grid", placeItems: "center" }}>التحويلات</Link>
          {(can(me, "stock.waste") || can(me, "stock.donate")) && <Link className="btn" href="/stock/dispose" style={{ display: "inline-grid", placeItems: "center" }}>هالك وتبرعات</Link>}
          <Link className="btn" href="/boxes" style={{ display: "inline-grid", placeItems: "center" }}>تتبّع علبة</Link>
        </div>
      </div>
      <form className="card row">
        <label className="fld">الموقع<select name="loc" defaultValue={loc}><option value="">كل المواقع</option>{(locs ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld">السوبر ماركت<select name="m" defaultValue={m}><option value="">كل الأصناف</option><option value="own">السوبر ماركت الخاص بنا</option><option value="partner">سوبر ماركت الشريك</option></select></label>
        <button className="btn">اعرض</button>
      </form>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الصنف</th>{L.map((l) => <th key={l.id} style={{ textAlign: "center" }}>{l.name}</th>)}</tr></thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.item_id}>
                <td><Link href={`/items/${it.item_id}`}><b>{it.item_name}</b></Link> <span className="muted" style={{ fontSize: 12 }}>{boxed.has(it.item_id) ? "بالطبق" : it.unit}</span></td>
                {L.map((l) => {
                  const c = cell(it.item_id, l.id);
                  if (!c) return <td key={l.id} style={{ textAlign: "center" }}><span className="muted">—</span></td>;
                  const q = Number(c.qty).toFixed(it.unit === "قطعة" ? 0 : 2);
                  return <td key={l.id} style={{ textAlign: "center" }}>{boxed.has(it.item_id)
                    ? <Link href={`/items/${it.item_id}?loc=${l.id}`} style={{ color: "inherit" }}><b className="num" style={{ fontSize: 17 }}>{Number(c.boxes)}</b> <span style={{ fontSize: 12 }}>طبق</span><div className="muted num" style={{ fontSize: 11.5 }}>{q} {it.unit}</div></Link>
                    : <b className="num">{q}</b>}</td>;
                })}
              </tr>
            ))}
            {!items.length && <tr><td colSpan={L.length + 1} className="muted">لا يوجد رصيد بعد — أول علبة تُغلَّف تظهر هنا</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="note">الرصيد محسوب من دفتر الحركات: كل تغليف وتحويل وبيع وهالك سطر، ولا يُكتب أي رقم يدوياً. علب روستو تُعدّ بالطبق برقمها المميز — اضغط على الرقم لترى كل طبق وحالته وآخر تغيير عليه.</div>
    </>
  );
}
