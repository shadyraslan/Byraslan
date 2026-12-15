import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import Refresh from "./Refresh";
import BookingBox from "./BookingBox";

const STEPS: [string, string][] = [["new", "وصلنا طلبك"], ["accepted", "تم القبول"], ["preparing", "قيد التجهيز"], ["ready", "جاهز"], ["out", "مع الطيار"], ["delivered", "تم التسليم"]];
type T = { no: number; status: string; branch: string; est_total: number; total: number | null; fee: number; cancel_reason: string | null; booking?: boolean; scheduled_for?: string; slot?: string; can_edit?: boolean; edit_until?: string | null; deposit?: number; deposit_paid?: boolean; district_id?: number | null; lines: { name: string; unit: string; qty: number; prepared: number; price: number }[] };

export default async function Track({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("track_order", { p_token: token });
  if (!data) notFound();
  const o = data as T;
  const idx = STEPS.findIndex(([k]) => k === o.status);
  const final = o.total != null;
  const lineTotal = (l: T["lines"][number]) => (l.prepared > 0 ? l.prepared : l.qty) * l.price;
  const sub = o.lines.reduce((a, l) => a + lineTotal(l), 0);
  return (
    <div className="shop">
      <header className="shophead"><img src="/logo.png" alt="By Raslan" /><b>طلب رقم {o.no}</b></header>
      <div className="shopbody">
        {o.status !== "delivered" && o.status !== "cancelled" && <Refresh />}
        {o.status === "cancelled" ? <div className="badmsg">تم إلغاء الطلب {o.cancel_reason ? `— ${o.cancel_reason}` : ""}</div> : (
          <div className="steps">{STEPS.map(([k, l], i) => <div key={k} className={i <= idx ? "on" : ""}><span>{i + 1}</span>{l}</div>)}</div>
        )}
        {o.booking && o.status !== "cancelled" && o.scheduled_for && (
          <BookingBox token={token} district={o.district_id ?? null} when={o.scheduled_for} slot={o.slot ?? ""} canEdit={!!o.can_edit} deposit={Number(o.deposit ?? 0)} depositPaid={!!o.deposit_paid} editUntil={o.edit_until ?? null} />
        )}
        <div className="card">
          <div className="muted">فرع {o.branch}</div>
          {o.lines.map((l, i) => <div key={i} className="row" style={{ justifyContent: "space-between" }}><span>{l.name} <span className="num">{l.prepared > 0 ? l.prepared : l.qty} {l.unit}</span></span><b className="num">{Math.round(lineTotal(l))}</b></div>)}
          <div className="row" style={{ justifyContent: "space-between" }}><span>التوصيل</span><b className="num">{o.fee}</b></div>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 18 }}><span>{final ? "الإجمالي" : "الإجمالي (تقريبي لحد الوزن)"}</span><b className="num">{Math.round(final ? Number(o.total) : sub + Number(o.fee))} ج</b></div>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}><span className="muted" style={{ fontSize: 13 }}>احفظ هذا الرابط لتتابع طلبك</span><a className="btn" href={`/help?o=${token}`}>💬 مشكلة في الطلب؟</a></div>
      </div>
    </div>
  );
}
