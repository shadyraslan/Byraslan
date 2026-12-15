import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";

type Box = { sn: number; item: string; weight: number; packed_at: string; status: string; location: string | null;
  order: { no: number | null; out: number | null; material: number | null; overhead: number | null; unit_cost: number | null; costed: boolean };
  lots: { lot: string; item: string; supplier: string | null; qty: number | null; cost: number | null; received_at: string }[];
  cost: number; cost_basis: "order" | "average"; sale: { no: number; at: string; location: string; total: number } | null; profit: number | null };
type Ord = { no: number; item: string; out_qty: number | null; unit_cost: number | null; boxes: number; sold: number; sold_kg: number | null; revenue: number | null; cost: number | null; profit: number | null };
const f = (x: number | null | undefined) => (x == null ? "—" : (Math.round(Number(x) * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }));

/** ربح العلبة: من رقم العلبة ← أمر الإنتاج ← اللوتات (المورد وسعر الخامة) ← تكلفتها ← بيعها وربحها. وتحت: ربح كل أمر إنتاج. */
export default async function BoxProfit({ searchParams }: { searchParams: Promise<{ sn?: string; from?: string; to?: string }> }) {
  const me = await getMe();
  if (!canSee(me, "acc.view") && !canSee(me, "acc.pnl") && !canSee(me, "prod.orders")) redirect("/dashboard");
  const sp = await searchParams;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  const from = sp.from || `${today.slice(0, 7)}-01`, to = sp.to || today;
  const sb = await supabaseServer();
  const sn = Number(String(sp.sn ?? "").replace(/\D/g, "")) || null;
  const [{ data: B }, { data: O }] = await Promise.all([
    sn ? sb.rpc("box_profit", { p_sn: sn }) : Promise.resolve({ data: null }),
    can(me, "acc.view") || can(me, "acc.pnl") ? sb.rpc("prod_order_profit", { p_from: from, p_to: to }) : Promise.resolve({ data: [] }),
  ]);
  const b = B as Box | null;
  const orders = (O ?? []) as Ord[];
  return (
    <>
      <div className="top"><h1>ربح العلبة وأمر الإنتاج</h1></div>
      <form className="card row" style={{ alignItems: "end", gap: 8 }}>
        <label className="fld" style={{ minWidth: 220 }}>رقم العلبة (أو امسح ملصقها)<input name="sn" defaultValue={sp.sn ?? ""} inputMode="numeric" dir="ltr" autoFocus /></label>
        <button className="btn pri">اعرض</button>
      </form>
      {sn && !b && <div className="card badmsg">لا توجد علبة بهذا الرقم</div>}
      {b && (
        <div className="card" style={{ lineHeight: 1.9 }}>
          <div><b>علبة #{b.sn}</b> · {b.item} · <span className="num">{f(b.weight)}</span> كجم · تم التعبئة {new Date(b.packed_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</div>
          <div>أمر الإنتاج: {b.order.no ? <b className="num">#{b.order.no}</b> : "—"} {b.order.costed ? <>· الناتج <span className="num">{f(b.order.out)}</span> كجم · خامات <span className="num">{f(b.order.material)}</span> + تشغيل <span className="num">{f(b.order.overhead)}</span> = <b className="num">{f(b.order.unit_cost)}</b> ج/كجم</> : "· تكلفة الأمر لم تُحسب بعد (تُحسب عند انتهاء الأمر)"}</div>
          {!!b.lots.length && (
            <table style={{ margin: "6px 0" }}>
              <thead><tr><th>اللوت</th><th>الخامة</th><th>المورد</th><th>الكمية في الأمر</th><th>سعر الخامة</th><th>تم الاستلام</th></tr></thead>
              <tbody>{b.lots.map((l) => <tr key={l.lot}><td className="num">{l.lot}</td><td>{l.item}</td><td>{l.supplier ?? "—"}</td><td className="num">{f(l.qty)}</td><td className="num">{f(l.cost)}</td><td className="num">{l.received_at?.slice(0, 10)}</td></tr>)}</tbody>
            </table>
          )}
          <div>تكلفة العلبة: <b className="num">{f(b.cost)}</b> ج {b.cost_basis === "average" && <span className="muted">(بمتوسط تكلفة الصنف — الأمر لم يُحسب بعد)</span>}</div>
          <div>{b.sale ? <>تم بيعها في فاتورة <b className="num">#{b.sale.no}</b> بـ <b className="num">{f(b.sale.total)}</b> ج · الربح: <b className="num" style={{ color: (b.profit ?? 0) < 0 ? "var(--bad)" : "var(--ok, #16a34a)" }}>{f(b.profit)}</b> ج</> : <span className="muted">لم تُبع بعد (الحالة: {b.status})</span>}</div>
        </div>
      )}
      {(can(me, "acc.view") || can(me, "acc.pnl")) && (
        <>
          <form className="card row" style={{ alignItems: "end", gap: 8 }}>
            {sp.sn && <input type="hidden" name="sn" value={sp.sn} />}
            <label className="fld">أوامر من<input type="date" name="from" defaultValue={from} /></label>
            <label className="fld">لحد<input type="date" name="to" defaultValue={to} /></label>
            <button className="btn">اعرض</button>
          </form>
          <div className="card" style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>الأمر</th><th>المنتج</th><th>الناتج كجم</th><th>تكلفة الكيلو</th><th>العلب</th><th>تم البيع</th><th>الإيراد</th><th>التكلفة</th><th>الربح</th></tr></thead>
              <tbody>
                {orders.map((o) => <tr key={o.no}><td className="num">#{o.no}</td><td>{o.item}</td><td className="num">{f(o.out_qty)}</td><td className="num">{f(o.unit_cost)}</td><td className="num">{o.boxes}</td><td className="num">{o.sold}</td><td className="num">{f(o.revenue)}</td><td className="num">{f(o.cost)}</td><td className="num" style={{ color: (o.profit ?? 0) < 0 ? "var(--bad)" : undefined }}><b>{f(o.profit)}</b></td></tr>)}
                {!orders.length && <tr><td colSpan={9} className="muted">لا توجد أوامر منتهية في هذه الفترة</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
