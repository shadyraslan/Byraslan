import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { saveOverhead, saveRecipe } from "./actions";
import RecipeImport from "./RecipeImport";

const f = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** وصفة كل منتج: كام كيلو من كل خامة بيطلع ١ كيلو منتج (شاملة التصافي والهالك). أمر الإنتاج لما يخلص بيسحب كل خامة من مخزنها (الفراخ، التوابل، المستهلكات…) ويحسب تكلفة الكيلو. */
export default async function Recipes() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [{ data: prods }, { data: raws }, { data: rec }, { data: st }, { data: done }] = await Promise.all([
    sb.from("items").select("id,name,unit,cost").eq("active", true).is("deleted_at", null).eq("kind", "product").eq("arm", "rostos").order("name"),
    sb.from("items").select("id,name,unit,cost,kind").eq("active", true).is("deleted_at", null).in("kind", ["raw", "mix", "pack"]).order("name"),
    sb.from("item_recipes").select("product_id,raw_item_id,qty_per_unit"),
    sb.from("settings").select("value").eq("key", "prod.cost").maybeSingle(),
    sb.from("prod_orders").select("no,item_id,out_qty,material_cost,overhead_cost,unit_cost,costed_at").not("costed_at", "is", null).order("costed_at", { ascending: false }).limit(15),
  ]);
  const rate = Number((st?.value as { overhead_per_kg?: number } | null)?.overhead_per_kg ?? 0);
  const cost = new Map((raws ?? []).map((r) => [Number(r.id), Number(r.cost ?? 0)]));
  const pname = new Map((prods ?? []).map((p) => [Number(p.id), p.name]));
  const edit = can(me, "items.edit") || can(me, "prod.orders");
  return (
    <>
      <div className="crumbs"><Link href="/production">أوامر الإنتاج</Link> ‹ <span>الوصفات والتكلفة</span></div>
      <div className="top"><h1>وصفات المنتجات وتكلفة الإنتاج</h1></div>
      <div className="note">لكل منتج: <b>كم كيلو (أو قطعة) من كل خامة يُنتج ١ كيلو منتج</b>، شاملة التصافي. مثال: صدور متبلة = ١٫١٨ كجم صدور + ٠٫٠٥ كجم تتبيلة + ١ علبة. عند انتهاء أمر الإنتاج، يسحب النظام كل خامة من مخزنها بتكلفتها، ويحسب تكلفة الكيلو = الخامات + تكلفة التشغيل لكل كيلو، وهذه التكلفة تدخل في متوسط تكلفة المنتج والأرباح.</div>
      {(can(me, "acc.close") || can(me, "acc.pnl")) && (
        <form action={saveOverhead} className="card row" style={{ alignItems: "end", gap: 8 }}>
          <label className="fld">تكلفة التشغيل لكل كيلو منتج (عمالة + كهرباء + غاز… تقديري)<input name="rate" defaultValue={rate} inputMode="decimal" dir="ltr" style={{ width: 100 }} /></label>
          <button className="btn">احفظ</button>
          <span className="muted" style={{ fontSize: 12.5 }}>تُحمَّل على المنتج وتُخصم من المصروفات (حساب 5299) حتى لا تُحسب مرتين.</span>
        </form>
      )}
      {edit && <RecipeImport current={(rec ?? []).map((l) => {
        const pr = (prods ?? []).find((p) => Number(p.id) === Number(l.product_id));
        const rw = (raws ?? []).find((r) => Number(r.id) === Number(l.raw_item_id));
        return { product: pr?.name ?? "", product_unit: pr?.unit ?? "كجم", raw: rw?.name ?? "", raw_unit: rw?.unit ?? "كجم", qty: Number(l.qty_per_unit), cost: rw?.cost != null ? Number(rw.cost) : null };
      }).filter((x) => x.product && x.raw)} />}
      {!(raws ?? []).length && <div className="card badmsg">لا توجد خامات مسجّلة بعد — أضف الخامات كأصناف نوعها «خامة» من الأصناف.</div>}
      {(prods ?? []).map((p) => {
        const lines = (rec ?? []).filter((r) => Number(r.product_id) === Number(p.id));
        const est = lines.reduce((a, l) => a + Number(l.qty_per_unit) * (cost.get(Number(l.raw_item_id)) ?? 0), 0) + rate;
        const rows = [...lines.map((l) => ({ raw: Number(l.raw_item_id), qty: Number(l.qty_per_unit) })), ...Array.from({ length: Math.max(2, 5 - lines.length) }, () => ({ raw: 0, qty: 0 }))];
        return (
          <form key={p.id} action={saveRecipe} className="card">
            <input type="hidden" name="item" value={p.id} />
            <div className="row" style={{ gap: 10, alignItems: "center", marginBottom: 6 }}>
              <b style={{ flex: 1 }}>{p.name}</b>
              <span className="muted" style={{ fontSize: 12.5 }}>تكلفة الكيلو المتوقعة: <b className="num">{lines.length ? f(est) : "—"}</b> ج · المتوسط الحالي: <b className="num">{p.cost ? f(Number(p.cost)) : "—"}</b> ج</span>
            </div>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {rows.map((l, i) => (
                <span key={i} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                  <select name="raw" defaultValue={l.raw || ""} disabled={!edit} style={{ width: 170 }}>
                    <option value="">— خامة —</option>
                    {(raws ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}{r.cost ? ` (${f(Number(r.cost))})` : ""}</option>)}
                  </select>
                  <input name="qty" defaultValue={l.qty || ""} inputMode="decimal" dir="ltr" placeholder="كجم/كجم" disabled={!edit} style={{ width: 80 }} />
                </span>
              ))}
              {edit && <button className="btn sm">احفظ الوصفة</button>}
            </div>
          </form>
        );
      })}
      {!!done?.length && (
        <div className="card" style={{ overflowX: "auto" }}>
          <h2 style={{ marginTop: 0 }}>آخر أوامر تم حساب تكلفتها</h2>
          <table>
            <thead><tr><th>الأمر</th><th>المنتج</th><th>الناتج</th><th>الخامات</th><th>التشغيل</th><th>تكلفة الكيلو</th></tr></thead>
            <tbody>{done.map((o) => <tr key={o.no}><td className="num">{o.no}</td><td>{pname.get(Number(o.item_id)) ?? o.item_id}</td><td className="num">{f(Number(o.out_qty))}</td><td className="num">{f(Number(o.material_cost))}</td><td className="num">{f(Number(o.overhead_cost))}</td><td className="num"><b>{f(Number(o.unit_cost))}</b></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
