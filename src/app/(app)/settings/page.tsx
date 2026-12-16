import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, need, canSee } from "@/lib/perms";

async function save(fd: FormData) {
  "use server";
  await need("settings.edit");
  const sb = await supabaseServer();
  const rows = [
    { key: "online.open", value: fd.get("open") === "on" },
    { key: "online.min_order", value: Number(fd.get("min") || 0) },
    { key: "online.late_minutes", value: Number(fd.get("late") || 45) },
    { key: "online.weight_note", value: String(fd.get("note") || "") },
    { key: "app.test_mode", value: fd.get("test") === "on" },
    { key: "stock.count", value: { blind: fd.get("cblind") === "on", reason_over: Math.max(Number(fd.get("creason") || 0), 0) } },
    { key: "limits.orders_per_hour", value: Math.max(Number(fd.get("oph") ?? 10), 0) },
    { key: "auth.pin_min", value: Math.max(Number(fd.get("pinmin") || 6), 4) },
    { key: "pos.refresh_minutes", value: Math.max(Number(fd.get("posmin") || 1), 0.25) },
    { key: "online.offline_reroute_minutes", value: Math.max(Number(fd.get("reroute") || 0), 0) },
    { key: "scale_barcode", value: {
      prefix: String(fd.get("sc_prefix") || "20").trim().replace(/[؟]/g, "?"), plu_digits: Number(fd.get("sc_plu") || 5), weight_digits: Number(fd.get("sc_w") || 5),
      decimals: Number(fd.get("sc_dec") || 3), type: String(fd.get("sc_type") || "weight"), double_read_sec: 1 } },
    { key: "receipt", value: {
      thanks: String(fd.get("rc_thanks") || "").trim(), motto: String(fd.get("rc_motto") || "").trim(), policy: String(fd.get("rc_policy") || "").trim(), cs_phone: String(fd.get("rc_cs") || "").trim(),
      tax_no: String(fd.get("rc_tax") || "").trim(), cr_no: String(fd.get("rc_cr") || "").trim() } },
    { key: "purchase.auto", value: { on: fd.get("pa_on") === "on", approve: fd.get("pa_appr") === "on", up_to: Math.max(Number(fd.get("pa_up") || 2), 1) } },
    { key: "pricing.follow_cost", value: { on: fd.get("fc_on") === "on", auto: fd.get("fc_auto") === "on", margin_pct: Math.max(Number(fd.get("fc_m") || 0), 0),
      round: Math.max(Number(fd.get("fc_r") || 0), 0), min_change_pct: Math.max(Number(fd.get("fc_min") || 0), 0) } },
    { key: "production.bookings", value: { on: fd.get("pb_on") === "on", days: Math.max(Math.round(Number(fd.get("pb_days") || 0)), 0) } },
    { key: "pricing.app_follows_shop", value: { on: fd.get("af_on") === "on" } },
    { key: "app.support", value: {
      whatsapp: String(fd.get("wa") || "").trim(), phone: String(fd.get("phone") || "").trim(), hours: String(fd.get("hours") || "").trim(),
      faq: String(fd.get("faq") || "").split(/\n/).map((l) => l.split("|").map((x) => x.trim())).filter((x) => x[0] && x[1]).map((x) => [x[0], x.slice(1).join(" | ")]) } },
  ];
  await sb.from("settings").upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
  revalidatePath("/settings");
}

export default async function Settings() {
  const me = await getMe();
  if (!canSee(me, "settings.edit")) redirect("/dashboard");
  const sb = await supabaseServer();
  const [{ data: S }] = await Promise.all([
    sb.from("settings").select("key,value"),
    sb.from("locations").select("id,name").in("type", ["dark", "shop"]).order("sort"),
  ]);
  const g = (k: string) => (S ?? []).find((s) => s.key === k)?.value;
  return (
    <>
      <div className="top"><h1>الإعدادات</h1></div>
      <form action={save} className="card">
        <h2>الطلبات أونلاين</h2>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" name="open" defaultChecked={g("online.open") !== false} style={{ width: 22, height: 22 }} /> استقبال الطلبات مفتوح</label>
        <div className="row">
          <label className="fld">أقل طلب (ج)<input name="min" defaultValue={String(g("online.min_order") ?? 300)} inputMode="numeric" dir="ltr" /></label>
          <label className="fld">يُعتبر الطلب متأخراً بعد (دقيقة)<input name="late" defaultValue={String(g("online.late_minutes") ?? 45)} inputMode="numeric" dir="ltr" /></label>
        </div>
        <div className="muted" style={{ fontSize: 13 }}>سعر التوصيل والفرع يُحددان من الحي في <a href="/zones"><b>مناطق التوصيل</b></a>.</div>
        <label className="fld" style={{ display: "grid" }}>ملاحظة الوزن للعميل<input name="note" defaultValue={String(g("online.weight_note") ?? "")} /></label>
        <div className="muted" style={{ fontSize: 13 }}>لينك صفحة الطلب للعملاء: <b dir="ltr">byraslan.vercel.app/order</b> — الأسعار من شاشة أسعار الفروع (عمود التطبيق)</div>
        <h2 style={{ marginTop: 14 }}>الكاشير</h2>
        <label className="fld">الكاشير يحدّث الأسعار والعلب كل (دقيقة)<input name="posmin" defaultValue={String(g("pos.refresh_minutes") ?? 1)} inputMode="decimal" dir="ltr" style={{ width: 100 }} /></label>
        <div className="muted" style={{ fontSize: 13 }}>وإذا مُسح كود غير موجود على الجهاز والإنترنت يعمل، يسأل النظام مباشرة.</div>
        <label className="fld">إذا انقطع إنترنت كاشير الفرع أكثر من (دقيقة) تذهب طلبات الأونلاين الجديدة للفرع الاحتياطي — 0 = لا يتم التحويل<input name="reroute" defaultValue={String(g("online.offline_reroute_minutes") ?? 5)} inputMode="numeric" dir="ltr" style={{ width: 100 }} /></label>
        <h2 style={{ marginTop: 14 }}>فاتورة طلبات الأونلاين</h2>
        {(() => { const rc = (g("receipt") ?? {}) as { motto?: string; thanks?: string; policy?: string; cs_phone?: string; tax_no?: string; cr_no?: string }; return (
          <div style={{ display: "grid", gap: 8 }}>
            <label className="fld">الجملة التي أسفل اللوجو<input name="rc_motto" defaultValue={rc.motto ?? "طازة كل يوم… وبضمير"} /></label>
            <label className="fld">جملة الشكر<input name="rc_thanks" defaultValue={rc.thanks ?? ""} /></label>
            <label className="fld">سياسة الاستبدال (تُطبع أسفل الفاتورة)<textarea name="rc_policy" rows={2} defaultValue={rc.policy ?? ""} /></label>
            <div className="row">
              <label className="fld">رقم خدمة العملاء<input name="rc_cs" defaultValue={rc.cs_phone ?? ""} dir="ltr" /></label>
              <label className="fld">الملف الضريبي<input name="rc_tax" defaultValue={rc.tax_no ?? ""} dir="ltr" /></label>
              <label className="fld">السجل التجاري<input name="rc_cr" defaultValue={rc.cr_no ?? ""} dir="ltr" /></label>
            </div>
          </div>
        ); })()}
        <h2 style={{ marginTop: 14 }}>باركود الميزان</h2>
        {(() => { const sc = (g("scale_barcode") ?? {}) as { prefix?: string; plu_digits?: number; weight_digits?: number; decimals?: number; type?: string }; return (
          <>
            <div className="row">
              <label className="fld">يبدأ بـ (؟ = أي رقم مهمَل)<input name="sc_prefix" defaultValue={sc.prefix ?? "20"} dir="ltr" style={{ width: 70 }} /></label>
              <label className="fld">أرقام كود الصنف<input name="sc_plu" defaultValue={sc.plu_digits ?? 5} dir="ltr" style={{ width: 70 }} /></label>
              <label className="fld">الملصق فيه<select name="sc_type" defaultValue={sc.type ?? "weight"}><option value="weight">الوزن</option><option value="price">السعر</option></select></label>
              <label className="fld">أرقام الوزن/السعر<input name="sc_w" defaultValue={sc.weight_digits ?? 5} dir="ltr" style={{ width: 70 }} /></label>
              <label className="fld">منهم عشري<input name="sc_dec" defaultValue={sc.decimals ?? 3} dir="ltr" style={{ width: 70 }} /></label>
            </div>
            <div className="muted" style={{ fontSize: 13 }}>مثال بهذه الإعدادات: <b dir="ltr">{(sc.prefix ?? "20").replace(/\?/g, "5")}{"0".repeat(Math.max((sc.plu_digits ?? 5) - 3, 0))}123{"0".repeat(Math.max((sc.weight_digits ?? 5) - 4, 0))}1250X</b> = صنف كود 123 و{(sc.type ?? "weight") === "price" ? "سعر" : "وزن"} {1250 / 10 ** (sc.decimals ?? 3)}. كود الصنف على الميزان يُكتب في الصنف (كود الميزان).</div>
          </>
        ); })()}
        <h2 style={{ marginTop: 14 }}>خدمة العملاء (تظهر في التطبيق)</h2>
        {(() => { const sp = (g("app.support") ?? {}) as { whatsapp?: string; phone?: string; hours?: string; faq?: [string, string][] }; return (
          <>
            <div className="row">
              <label className="fld">واتساب<input name="wa" defaultValue={sp.whatsapp ?? ""} placeholder="201000000000" dir="ltr" /></label>
              <label className="fld">تليفون<input name="phone" defaultValue={sp.phone ?? ""} placeholder="19xxx" dir="ltr" /></label>
              <label className="fld">المواعيد<input name="hours" defaultValue={sp.hours ?? ""} placeholder="كل يوم 9ص – 11م" /></label>
            </div>
            <label className="fld" style={{ display: "grid" }}>الأسئلة المتكررة — كل سطر: السؤال | الإجابة
              <textarea name="faq" rows={5} defaultValue={(sp.faq ?? []).map((x) => `${x[0]} | ${x[1]}`).join("\n")} />
            </label>
          </>
        ); })()}
        <h2 style={{ marginTop: 14 }}>تطبيق العميل</h2>
        <label className="row" style={{ gap: 8, color: g("app.test_mode") === true ? "var(--bad)" : undefined }}><input type="checkbox" name="test" defaultChecked={g("app.test_mode") === true} style={{ width: 22, height: 22 }} /> وضع التجربة: الدخول بأي رقم من غير كود SMS — <b>لازم يتقفل قبل ما التطبيق ينزل للناس</b></label>
        <h2 style={{ marginTop: 14 }}>الجرد</h2>
        <div className="row">
          <label className="row" style={{ gap: 6 }}><input type="checkbox" name="cblind" defaultChecked={(g("stock.count") as { blind?: boolean } | undefined)?.blind !== false} /> جرد أعمى (من يعدّ لا يرى رصيد النظام)</label>
          <label className="fld">الفرق الذي يستلزم سبباً (ج، 0 = غير مطلوب)<input name="creason" type="number" min={0} defaultValue={Number((g("stock.count") as { reason_over?: number } | undefined)?.reason_over ?? 0)} /></label>
        </div>
        <h2 style={{ marginTop: 14 }}>المشتريات: أوامر الشراء الأوتوماتيك</h2>
        {(() => { const pa = (g("purchase.auto") ?? {}) as { on?: boolean; approve?: boolean; up_to?: number }; return (
          <div className="row">
            <label className="row" style={{ gap: 6 }}><input type="checkbox" name="pa_on" defaultChecked={pa.on !== false} /> اعمل أمر شراء تلقائياً عندما يصل الصنف للحد الأدنى</label>
            <label className="row" style={{ gap: 6 }}><input type="checkbox" name="pa_appr" defaultChecked={pa.approve !== false} /> الأمر الأوتوماتيك يستنى اعتماد قبل ما يتبعت</label>
            <label className="fld">إذا لم يكن للصنف «كمية طلب»: اطلب حتى كم ضعف الحد الأدنى<input name="pa_up" type="number" min={1} step="0.5" defaultValue={Number(pa.up_to ?? 2)} /></label>
          </div>
        ); })()}
        <h2 style={{ marginTop: 14 }}>الإنتاج: الحجوزات في الأمر الأوتوماتيك</h2>
        {(() => { const pb = (g("production.bookings") ?? {}) as { on?: boolean; days?: number }; return (
          <>
            <div className="row">
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="pb_on" defaultChecked={pb.on !== false} /> أمر الإنتاج التلقائي = كمية التصنيع + المطلوب في الحجوزات (وإذا لم يبدأ الأمر بعد يكبر تلقائياً)</label>
              <label className="fld">حجوزات اليوم + كم يوم بعده<input name="pb_days" type="number" min={0} step={1} defaultValue={Number(pb.days ?? 0)} /></label>
            </div>
            <div className="muted" style={{ fontSize: 13 }}>مثال: الحد الأدنى 2 وكمية التصنيع 10 وتوجد حجوزات 10 → يصبح الأمر 20. 0 = حجوزات اليوم فقط.</div>
          </>
        ); })()}
        <h2 style={{ marginTop: 14 }}>سعر التطبيق</h2>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" name="af_on" defaultChecked={(g("pricing.app_follows_shop") as { on?: boolean } | undefined)?.on !== false} /> سعر التطبيق = سعر الدارك ستور المربوط به العميل (أي تغيير في سعر الفرع ينتقل للتطبيق تلقائياً)</label>
        <h2 style={{ marginTop: 14 }}>سعر الرف يتبع سعر الاستلام (السوبر ماركت)</h2>
        {(() => { const fc = (g("pricing.follow_cost") ?? {}) as { on?: boolean; auto?: boolean; margin_pct?: number; round?: number; min_change_pct?: number }; return (
          <>
            <div className="row">
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="fc_on" defaultChecked={fc.on !== false} /> لما التكلفة تتغير في الاستلام، سعر الرف يتحرك بنفس النسبة</label>
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="fc_auto" defaultChecked={fc.auto !== false} /> يُطبَّق تلقائياً (إذا كان مغلقاً: ينتظر الموافقة في «أسعار تغيّرت»)</label>
            </div>
            <div className="row">
              <label className="fld">هامش الربح لصنف ليس له سعر (%)<input name="fc_m" type="number" min={0} step="0.5" defaultValue={Number(fc.margin_pct ?? 25)} /></label>
              <label className="fld">قرّب السعر لأقرب (ج)<input name="fc_r" type="number" min={0} step="0.25" defaultValue={Number(fc.round ?? 0.5)} /></label>
              <label className="fld">تجاهل تغيير التكلفة الأقل من (%)<input name="fc_min" type="number" min={0} step="0.5" defaultValue={Number(fc.min_change_pct ?? 1)} /></label>
            </div>
          </>
        ); })()}
        <h2 style={{ marginTop: 14 }}>الأمان</h2>
        <div className="row">
          <label className="fld">أقصى عدد طلبات من نفس الرقم في الساعة (0 = من غير حد)<input name="oph" type="number" min={0} defaultValue={Number(g("limits.orders_per_hour") ?? 10)} /></label>
          <label className="fld">أقل عدد أرقام للرقم السري الخاص بالموظفين<input name="pinmin" type="number" min={4} defaultValue={Number(g("auth.pin_min") ?? 6)} /></label>
        </div>
        <button className="btn pri" style={{ marginTop: 8 }}>حفظ</button>
      </form>
    </>
  );
}
