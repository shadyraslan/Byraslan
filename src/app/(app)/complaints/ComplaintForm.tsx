"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import SuggestInput from "@/components/SuggestInput";

type Cust = { found: boolean; name: string | null; orders: { no: number; status: string; at: string; total: number }[] };
const SRC: [string, string][] = [["phone", "تليفون"], ["whatsapp", "واتساب"], ["app", "التطبيق"], ["branch", "في الفرع"], ["staff", "موظف"]];

/** تسجيل شكوى: الاسم بيتجاب من الرقم لوحده، وطلبات العميل بتظهر تختار منها (فمينفعش تحط طلب مش بتاعه).
 *  لو جاية من محادثة: بيانات العميل والتذكرة جاهزة، والباقي (الشكوى، رقم الطلب، الفرع، التفاصيل) بيتكتب بإيد. */
export default function ComplaintForm({ action, locs, init }: {
  action: (fd: FormData) => void; locs: { id: string; name: string }[];
  init: { phone?: string; name?: string; ticket?: string; src?: string; orderNo?: string; open?: boolean };
}) {
  const [phone, setPhone] = useState(init.phone ?? "");
  const [name, setName] = useState(init.name ?? "");
  const [cust, setCust] = useState<Cust | null>(null);
  const [order, setOrder] = useState(init.orderNo ?? "");
  useEffect(() => {
    const p = phone.replace(/\D/g, "");
    if (p.length < 10) { setCust(null); return; }
    const t = setTimeout(async () => {
      const { data } = await supabaseBrowser().rpc("cs_customer", { p_phone: p });
      const c = data as Cust | null;
      setCust(c);
      if (c?.name) setName((n) => n || c.name || "");
    }, 250);
    return () => clearTimeout(t);
  }, [phone]);
  return (
    <details className="card" open={init.open}>
      <summary><b>+ سجّل شكوى</b>{init.ticket && <span className="muted"> — من محادثة خدمة العملاء</span>}</summary>
      <form action={action} autoComplete="off" style={{ display: "grid", gap: 8, marginTop: 8 }}>
        {init.ticket && <input type="hidden" name="ticket" value={init.ticket} />}
        <div className="row">
          <label className="fld" style={{ minWidth: 180 }}>موبايل العميل
            <SuggestInput name="phone" kind="customer" onType={(v) => { setPhone(v); }} defaultValue={init.phone ?? ""} inputMode="tel" dir="ltr" submit={false}
              placeholder="اكتب الرقم أو الاسم" onPick={(s) => { setPhone(s.value); if (s.label && !/^\d+$/.test(s.label)) setName(s.label); }} />
          </label>
          <label className="fld">اسمه<input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="يُجلب من الرقم" /></label>
          <label className="fld">جت منين<select name="source" defaultValue={init.src ?? "phone"}>{SRC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        </div>
        <div className="row">
          <label className="fld">رقم الطلب (لو فيه)
            {cust?.orders?.length
              ? <select name="order" value={order} onChange={(e) => setOrder(e.target.value)} style={{ minWidth: 220 }}>
                  <option value="">— ليس على طلب —</option>
                  {cust.orders.map((o) => <option key={o.no} value={o.no}>#{o.no} · {Math.round(o.total)} ج · {new Date(o.at).toLocaleDateString("ar-EG", { day: "numeric", month: "short" })}</option>)}
                </select>
              : <input name="order" value={order} onChange={(e) => setOrder(e.target.value)} inputMode="numeric" dir="ltr" style={{ width: 110 }} />}
          </label>
          <label className="fld">الفرع<select name="loc"><option value="">من الطلب</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        </div>
        {phone && cust && !cust.found && <div className="muted" style={{ fontSize: 12.5 }}>هذا الرقم غير مسجّل كعميل — ستُسجَّل الشكوى بالرقم والاسم الذي كتبته.</div>}
        <label className="fld">موضوع الشكوى<input name="reason" required placeholder="مثلاً: الوزن ناقص، التوصيل تأخر، المنتج ليس طازجاً" /></label>
        <label className="fld">التفاصيل والملاحظات<textarea name="details" rows={2} /></label>
        <button className="btn pri" style={{ justifySelf: "start" }}>سجّل</button>
      </form>
    </details>
  );
}
