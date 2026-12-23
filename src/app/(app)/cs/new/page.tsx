import LostDemand from "@/components/LostDemand";
import Link from "next/link";
import SuggestInput from "@/components/SuggestInput";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Shop, { type Init } from "@/app/order/Shop";
import { saveCustomer } from "../actions";

type Cust = { found: boolean; id: number | null; name: string | null; notes: string | null; company: string | null; addresses: { address: string; floor: string | null; apt: string | null; landmark: string | null; district_id: number | null; district: string | null }[];
  orders: { no: number; status: string; at: string; total: number; district_id: number | null; address: string | null; lines: { item_id: number; name: string; qty: number }[] | null }[] };

/** طلب واتساب / تليفون: رقم العميل ← كارته وعناوينه وطلباته ← نفس شاشة الطلب، أو لينك سلة جاهزة */
export default async function CsNew({ searchParams }: { searchParams: Promise<{ phone?: string; ch?: string; re?: string; a?: string; err?: string; addr?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "cs.agent") && !canSee(me, "orders.handle")) redirect("/dashboard");
  const sb = await supabaseServer();
  const phone = (sp.phone ?? "").replace(/\D/g, "");
  const ch = sp.ch === "phone" ? "phone" : "whatsapp";
  const [{ data: cfgD }, custR, { data: bk }] = await Promise.all([
    sb.rpc("app_config"),
    phone.length >= 10 ? sb.rpc("cs_customer", { p_phone: phone }) : Promise.resolve({ data: null }),
    sb.from("settings").select("value").eq("key", "booking").maybeSingle(),
  ]);
  const bcfg = (bk?.value ?? {}) as { on?: boolean; days_ahead?: number };
  const cfg = (cfgD ?? {}) as { note?: string; open?: boolean; min_order?: number; districts?: { id: number; name: string; city: string; branch: string | null; branch_name: string | null; fee: number }[] };
  const D = (cfg.districts ?? []).map((d) => ({ ...d, id: Number(d.id), fee: Number(d.fee) }));
  const c = custR.data as Cust | null;
  const addr = c?.addresses[Number(sp.a ?? 0)] ?? null;
  const last = sp.re ? c?.orders.find((o) => String(o.no) === sp.re) : undefined;
  const init: Init | undefined = phone.length >= 10 ? {
    district: last?.district_id ?? addr?.district_id ?? null,
    cart: last ? Object.fromEntries((last.lines ?? []).map((l) => [l.item_id, Number(l.qty)])) : undefined,
    info: { name: c?.name ?? "", phone, address: last?.address ?? addr?.address ?? "", floor: addr?.floor ?? "", apt: addr?.apt ?? "", landmark: addr?.landmark ?? "" },
  } : undefined;
  const q = (x: Record<string, string>) => `/cs/new?${new URLSearchParams({ phone, ch, ...x })}`;
  // العميل لازم يبقى متسجّل بعنوان الأول — بعدها الطلب بيبدأ على طول من غير اختيار منطقة
  const needInfo = phone.length >= 10 && c && (!c.found || !c.addresses.length || sp.addr === "1");
  const { data: dists } = needInfo ? await sb.from("districts").select("id,name,city").eq("active", true).order("city").order("name") : { data: null };
  return (
    <>
      <div className="top"><h1>طلب واتساب / تليفون</h1><span className="row" style={{ gap: 8 }}><LostDemand source="cs" /><Link className="btn" href="/cs" style={{ display: "inline-grid", placeItems: "center" }}>→ خدمة العملاء</Link></span></div>
      <form className="card row" style={{ alignItems: "end" }}>
        <label className="fld">رقم العميل أو اسمه<SuggestInput name="phone" kind="customer" defaultValue={phone} autoFocus required placeholder="اكتب الموبايل أو الاسم" /></label>
        <label className="fld">جه منين<select name="ch" defaultValue={ch}><option value="whatsapp">واتساب</option><option value="phone">تليفون</option></select></label>
        <button className="btn pri">دوّر</button>
      </form>
      {sp.err && <div className="badmsg">{sp.err}</div>}
      {needInfo && (
        <form action={saveCustomer} className="card" style={{ display: "grid", gap: 8 }}>
          <b>{c?.found ? `عنوان جديد لـ ${c.name ?? "العميل"}` : "عميل جديد — سجّل بياناته أولاً"}</b>
          <input type="hidden" name="back" value="new" /><input type="hidden" name="ch" value={ch} /><input type="hidden" name="phone" value={phone} />
          <div className="row">
            <label className="fld" style={{ flex: 1 }}>الاسم<input name="name" defaultValue={c?.name ?? ""} required autoFocus /></label>
            <label className="fld" style={{ flex: 1 }}>المنطقة<select name="district" required defaultValue=""><option value="" disabled>اختار المنطقة</option>{(dists ?? []).map((d) => <option key={d.id} value={d.id}>{d.city} — {d.name}</option>)}</select></label>
          </div>
          <label className="fld">العنوان (الشارع ورقم العمارة)<input name="address" required /></label>
          <div className="row">
            <label className="fld">الدور<input name="floor" style={{ width: 90 }} /></label>
            <label className="fld">الشقة<input name="apt" style={{ width: 90 }} /></label>
            <label className="fld" style={{ flex: 1 }}>علامة مميزة<input name="landmark" placeholder="بجوار / أمام" /></label>
          </div>
          <div className="row">
            <label className="fld">نوع العنوان<select name="label" defaultValue="البيت"><option value="البيت">🏠 البيت</option><option value="الشغل">💼 الشغل</option><option value="مكان آخر">📍 مكان آخر</option></select></label>
            <label className="fld" style={{ flex: 1 }}>ملاحظات عن العميل<input name="notes" /></label>
          </div>
          <button className="btn pri" style={{ justifySelf: "start" }}>احفظ وكمّل الطلب</button>
        </form>
      )}
      {c && c.found && !!c.addresses.length && (
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div><b>{c.name || "عميل"}</b> <span className="muted" dir="ltr">{phone}</span>{c.company ? <span className="muted"> · {c.company}</span> : null}{c.notes ? <div style={{ fontSize: 13 }}>📝 {c.notes}</div> : null}</div>
            <div className="row" style={{ gap: 6 }}>
              {c.id && <Link className="btn" href={`/cs/customers/${c.id}`}>بياناته كاملة / تعديل</Link>}
              <Link href={q({ addr: "1" })} className="btn">+ عنوان جديد</Link>
            </div>
          </div>
          {!!c.addresses.length && <div style={{ display: "grid", gap: 6, marginTop: 6 }}>{c.addresses.map((a, i) => (
            <Link key={i} className={String(i) === (sp.a ?? "0") && !last ? "btn pri" : "btn"} href={q({ a: String(i) })} style={{ height: "auto", padding: "6px 10px", textAlign: "start", display: "block" }}>
              📍 <b>{a.district ?? ""}</b> — {a.address}{a.floor ? ` · الدور ${a.floor}` : ""}{a.apt ? ` · شقة ${a.apt}` : ""}{a.landmark ? ` · ${a.landmark}` : ""}
            </Link>))}</div>}
          {!!c.orders.length && (
            <div style={{ marginTop: 8 }}>
              <div className="muted">آخر طلباته — اضغط "نفس الطلب" ليُضاف إلى السلة:</div>
              {c.orders.slice(0, 4).map((o) => (
                <div key={o.no} className="row" style={{ justifyContent: "space-between", borderTop: "1px solid #eee", padding: "4px 0" }}>
                  <span><b>#{o.no}</b> · {Math.round(o.total)} ج · <span className="muted">{(o.lines ?? []).map((l) => `${l.name} ${l.qty}`).join("، ")}</span></span>
                  <Link className="btn" style={{ height: 30 }} href={q({ re: String(o.no) })}>نفس الطلب</Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {phone.length >= 10 && !needInfo && init?.district && (
        <div className="shop" style={{ minHeight: 0 }} key={`${phone}-${sp.re ?? ""}-${sp.a ?? ""}`}>
          <Shop districts={D} open={cfg.open !== false} minOrder={Number(cfg.min_order ?? 0)} channel={ch} note={cfg.note ?? ""} init={init} staff={{ channel: ch }} booking={{ on: bcfg.on !== false, days: Number(bcfg.days_ahead ?? 14) }} />
        </div>
      )}
    </>
  );
}
