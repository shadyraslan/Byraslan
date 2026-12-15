"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ScanInput from "@/components/ScanInput";
import { setStatus, scanToOrder, unscan, marketReceive } from "../actions";
import OrderClose from "@/components/OrderClose";
import OrderFix from "@/components/OrderFix";

type O = {
  id: number; no: number; status: string; address: string | null; note: string | null; pay_method: string; est_total: number; total: number | null; delivery_fee: number; discount: number; promo_code: string | null; driver: string | null; cancel_reason: string | null; created_at: string; channel: string;
  location_id: string; customer_id: number; fee_orig: number | null; branch_discount: number; branch_discount_note: string | null; rider_note: string | null; rider_id: number | null; tudzi_state?: string | null; tudzi_courier?: { courier?: { name?: string; phone?: string; plate?: string; vehicle?: string } } | null; tudzi_track?: string | null; tudzi_error?: string | null; floor: string | null; apt: string | null; landmark: string | null;
  customers: { name: string; phone: string; area: string | null } | null; locations: { name: string } | null;
  online_order_lines: { line: number; item_id: number; gift?: boolean; qty: number; unit_price: number; prepared: number; note?: string | null; picked?: number | null; recv_at?: string | null; items: { name: string; unit: string; arm?: string } | null }[];
  online_order_boxes: { box_sn: number; line: number; qty: number }[];
};
const ST: Record<string, string> = { new: "جديد", accepted: "تم القبول", preparing: "قيد التجهيز", ready: "جاهز", out: "مع الطيار", delivered: "تم التسليم", cancelled: "ملغي" };
const PAY: Record<string, string> = { cash: "كاش", card: "فيزا", instapay: "إنستاباي", credit: "آجل" };

export default function OrderDesk({ o, canCancel }: { o: O; canCancel: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [reason, setReason] = useState("");
  const [warn, setWarn] = useState(false);
  const off = o.online_order_lines.filter((l) => !l.gift && Number(l.qty) > 0 && Math.abs(Number(l.prepared || 0) - Number(l.qty)) / Number(l.qty) > 0.1);
  const isMk = (l: O["online_order_lines"][number]) => l.items?.arm === "market";
  const [pending, start] = useTransition();
  const run = (p: Promise<{ ok: true } | { ok: false; error: string }>, ok: string) => start(async () => { const r = await p; setMsg(r.ok ? { ok: true, t: ok } : { ok: false, t: (r as { error: string }).error }); router.refresh(); });
  const sub = o.online_order_lines.reduce((a, l) => a + l.prepared * l.unit_price, 0);
  const prep = ["accepted", "preparing"].includes(o.status);
  return (
    <>
      <div className="top noprint"><h1>طلب #{o.no} — {ST[o.status]}</h1></div>
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div><b>{o.customers?.name}</b> · <a href={`tel:${o.customers?.phone}`} className="num">{o.customers?.phone}</a>{" "}
            <a className="btn noprint" style={{ height: 30, display: "inline-grid", placeItems: "center" }} target="_blank" href={`https://wa.me/2${o.customers?.phone}`}>واتساب</a></div>
          <span className="muted">فرع {o.locations?.name} · {PAY[o.pay_method]}{o.channel !== "web" ? ` · ${o.channel === "phone" ? "تليفون" : "واتساب"}` : ""}</span>
        </div>
        <div>{o.customers?.area} — {o.address}{o.floor ? ` · الدور ${o.floor}` : ""}{o.apt ? ` · شقة ${o.apt}` : ""}{o.landmark ? ` · ${o.landmark}` : ""}</div>
        {o.rider_note && <div>ملاحظة للطيار: {o.rider_note}</div>}
        {o.note && <div style={{ color: "var(--bad)", fontWeight: 700 }}>ملاحظة: {o.note}</div>}
        {o.driver && <div>الطيار: {o.driver}</div>}
        {o.cancel_reason && <div className="badmsg">تم الإلغاء: {o.cancel_reason}</div>}
      </div>

      {prep && <div className="card noprint" style={{ border: "2px solid var(--y)" }}><h2>امسح العلب</h2><ScanInput placeholder="امسح QR العلبة أو باركود الصنف" onScan={(c) => start(async () => { const r = await scanToOrder(o.id, c); setMsg(r.ok ? { ok: true, t: `✓ ${r.msg}` } : { ok: false, t: r.error }); router.refresh(); })} /></div>}

      <div className="card">
        <table>
          <thead><tr><th>الصنف</th><th>المطلوب</th><th>المتحضّر</th><th>السعر</th><th>القيمة</th></tr></thead>
          <tbody>{o.online_order_lines.map((l) => {
            const boxes = o.online_order_boxes.filter((b) => b.line === l.line);
            const st = l.prepared <= 0 ? "var(--bad)" : Math.abs(l.prepared - l.qty) / l.qty > 0.2 ? "#b7791f" : "var(--good)";
            return (
              <tr key={l.line}><td><b>{l.items?.name}</b>{l.note && <div style={{ color: "var(--bad)", fontWeight: 700, fontSize: 13 }}>✂️ {l.note}</div>}
                <div className="row noprint" style={{ gap: 4 }}>{boxes.map((b) => <button key={b.box_sn} className="btn" style={{ height: 26, fontSize: 12 }} disabled={!prep && o.status !== "ready"} onClick={() => run(unscan(o.id, b.box_sn), `شلت العلبة #${b.box_sn}`)} title="إزالة العلبة">#{b.box_sn} · {b.qty} ✕</button>)}</div></td>
                <td className="num">{l.qty} {l.items?.unit}</td><td className="num" style={{ color: st, fontWeight: 700 }}>{isMk(l) && !l.recv_at ? (Number(l.picked ?? 0) > 0
                  ? <span className="row" style={{ gap: 4, flexWrap: "nowrap" }}><span style={{ color: "var(--good)" }}>✓ تم تجهيز {l.picked}</span>{prep && <button className="btn pri noprint" style={{ height: 26, fontSize: 12 }} disabled={pending} onClick={() => run(marketReceive(o.id, l.line), `استلمت ${l.items?.name}`)}>استلمها</button>}</span>
                  : <span className="muted" style={{ fontWeight: 400 }}>عند الديسباتشر</span>) : l.prepared}</td><td className="num">{l.unit_price}</td><td className="num">{Math.round(l.prepared * l.unit_price)}</td></tr>
            );
          })}</tbody>
        </table>
        <div className="row" style={{ justifyContent: "space-between", marginTop: 8 }}><span>التوصيل <b className="num">{o.delivery_fee}</b>{Number(o.discount) > 0 && <> · خصم <b className="num">{o.discount}</b>{o.promo_code ? ` (${o.promo_code})` : ""}</>}{Number(o.branch_discount) > 0 && <> · خصم الفرع <b className="num">{o.branch_discount}</b></>}{o.fee_orig != null && <> · تم إلغاء التوصيل</>}</span>
          <b className="num" style={{ fontSize: 20 }}>{o.total != null ? `الإجمالي ${Math.round(o.total)}` : `الإجمالي بالوزن الفعلي ${Math.round(sub + Number(o.delivery_fee) - Number(o.discount || 0) - Number(o.branch_discount || 0))}`} ج</b></div>
        <div className="muted num" style={{ fontSize: 12.5 }}>تقدير العميل: {Math.round(Number(o.est_total) + Number(o.delivery_fee) - Number(o.discount || 0))} ج</div>
      </div>

      <div className="card row noprint">
        {o.status === "new" && <button className="btn pri" disabled={pending} onClick={() => run(setStatus(o.id, "accepted"), "تم القبول — ابدأ مسح العلب")}>اقبل الطلب</button>}
        {prep && <button className="btn pri" disabled={pending} onClick={() => { if (off.length && !warn) return setWarn(true); setWarn(false); run(setStatus(o.id, "ready"), "جاهز"); }}>{warn ? "جاهز على أي حال" : "جاهز للتوصيل"}</button>}
        {["ready", "out", "delivered"].includes(o.status) && <a className="btn" href={`/print/order/${o.id}`} target="_blank" rel="noreferrer" style={{ display: "inline-grid", placeItems: "center" }}>🖨️ اطبع الفاتورة</a>}
        {canCancel && !["delivered", "cancelled"].includes(o.status) && <span className="row" style={{ marginInlineStart: "auto" }}><input placeholder="سبب الإلغاء" value={reason} onChange={(e) => setReason(e.target.value)} /><button className="btn" disabled={pending} onClick={() => run(setStatus(o.id, "cancelled", undefined, reason), "ملغي")}>إلغاء الطلب</button></span>}
      </div>
      <div className="noprint"><OrderClose o={{ id: o.id, status: o.status, pay_method: o.pay_method, loc: o.location_id, sub, fee: Number(o.delivery_fee), fee_orig: o.fee_orig, discount: Number(o.discount || 0), branch_discount: Number(o.branch_discount || 0), branch_discount_note: o.branch_discount_note, rider_note: o.rider_note, rider_id: o.rider_id, tudzi_state: o.tudzi_state ?? null, tudzi_courier: o.tudzi_courier ?? null, tudzi_track: o.tudzi_track ?? null, tudzi_error: o.tudzi_error ?? null }} onDone={(t) => { setMsg({ ok: true, t }); router.refresh(); }} /></div>
      {o.status !== "cancelled" && <div className="noprint"><OrderFix order={o.id} status={o.status} customerId={o.customer_id} lines={o.online_order_lines.map((l) => ({ line: l.line, item_id: l.item_id, name: l.items?.name ?? "", unit: l.items?.unit ?? "", qty: Number(l.qty), prepared: Number(l.prepared), price: Number(l.unit_price), note: l.note, gift: l.gift }))} onDone={(t) => { setMsg({ ok: true, t }); router.refresh(); }} /></div>}
      {warn && off.length > 0 && <div className="badmsg">⚠️ الكمية غير مطابقة للمطلوب: {off.map((l) => `${l.items?.name} ${l.prepared || 0} من ${l.qty}`).join(" · ")} — تأكد، أو اضغط «جاهز على أي حال»</div>}
      {msg && <div className={msg.ok && !msg.t.includes("⚠️") ? "okmsg" : "badmsg"}>{msg.t}</div>}
    </>
  );
}
