"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { getMenu, placeOrder, staffPlace, staffAdjust, makeCart, getSlots, bookOrder, editBooking, setPin, setAddrParts, type Menu, type Slot } from "./actions";

/** لينك لوكيشن (جوجل ماب/واتساب) أو "lat,lng" ← إحداثيات */
function parseLoc(t: string): { lat: number; lng: number } | null {
  const m = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ?? t.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ?? t.match(/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

type Dist = { id: number; name: string; city: string; branch: string | null; branch_name: string | null; fee: number };
const f = (n: number) => Math.round(n).toLocaleString("en-US");

export type Init = { district?: number | null; cart?: Record<number, number>; info?: { name?: string; phone?: string; address?: string; floor?: string; apt?: string; landmark?: string }; edit?: { token: string; no: number; date: string; slot: string } };
type Staff = { channel: "phone" | "whatsapp" };

/** نفس شاشة الطلب للعميل (الويب) وللموظف اللي بياخد الطلب واتساب/تليفون (staff) */
export default function Shop({ districts, open, minOrder, channel, note, init, staff, booking }: { districts: Dist[]; open: boolean; minOrder: number; channel: string; note: string; init?: Init; staff?: Staff; booking?: { on: boolean; days: number } }) {
  const edit = init?.edit;
  // اطلب دلوقتي ولا احجز لميعاد
  const [mode, setMode] = useState<"now" | "book">(edit ? "book" : "now");
  const [bdate, setBdate] = useState<string>(edit?.date ?? "");
  const [bslot, setBslot] = useState<string>(edit?.slot ?? "");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [dist, setDist] = useState<number | null>(init?.district ?? null);
  const [done, setDone] = useState<{ no?: number; token?: string; total?: number; link?: string; when?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const dd = districts.find((d) => d.id === dist);
  const loc = dd?.branch ?? null;
  const [menu, setMenu] = useState<Menu[] | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  // تعليمات خاصة لكل صنف (تقطيع، تتبيلة…) — بتظهر لوحدها في تقرير الحجوزات والفاتورة
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [step, setStep] = useState<"menu" | "info">("menu");
  const [info, setInfo] = useState({ name: "", phone: "", address: "", floor: "", apt: "", landmark: "", note: "", pay: "cash" });
  const [pin, setPinXY] = useState<{ lat: number; lng: number } | null>(null);
  const [pinMsg, setPinMsg] = useState("");
  const locate = () => {
    if (!navigator.geolocation) return setPinMsg("هذا الموبايل لا يعطي المكان");
    setPinMsg("بنحدد مكانك…");
    navigator.geolocation.getCurrentPosition((p) => { setPinXY({ lat: p.coords.latitude, lng: p.coords.longitude }); setPinMsg("📍 تم تحديد مكانك"); }, () => setPinMsg("تعذّر تحديد المكان — اكتب العنوان بالتفصيل"), { enableHighAccuracy: true, timeout: 15000 });
  };
  const pinIt = async (token?: string) => {
    if (token) { try { await setAddrParts(token, { floor: info.floor, apt: info.apt, landmark: info.landmark }); } catch {} }
    if (token && pin) { try { await setPin(token, pin.lat, pin.lng); } catch {} }
  };
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const br = dd && dd.branch ? { name: dd.branch_name ?? "", fee: dd.fee, min_order: minOrder } : null;

  useEffect(() => {
    if (staff || init?.info) { if (init?.info) setInfo((i) => ({ ...i, name: init.info?.name ?? "", phone: init.info?.phone ?? "", address: init.info?.address ?? "", floor: init.info?.floor ?? "", apt: init.info?.apt ?? "", landmark: init.info?.landmark ?? "" })); return; }
    try { const s = localStorage.getItem("rostos-info"); if (s) { const v = JSON.parse(s); setInfo((i) => ({ ...i, name: v.name ?? "", phone: v.phone ?? "", address: v.address ?? "", floor: v.floor ?? "", apt: v.apt ?? "", landmark: v.landmark ?? "" })); if (v.district) setDist(Number(v.district)); } } catch {}
  }, []);
  const firstLoad = useMemo(() => ({ v: true }), []);
  useEffect(() => {
    if (!loc) return;
    setMenu(null); getMenu(loc).then(setMenu);
    if (firstLoad.v && init?.cart) { setCart(init.cart); firstLoad.v = false; } else setCart({});
  }, [loc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === "book" && bdate && dist) { setSlots(null); getSlots(dist, bdate).then(setSlots); } }, [mode, bdate, dist]);
  const days = useMemo(() => Array.from({ length: Math.min(booking?.days ?? 14, 21) }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }); }), [booking?.days]);
  const dayName = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "short" });
  const site = typeof window !== "undefined" ? window.location.origin : "";
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); } catch { prompt("انسخ:", t); } setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const lines = () => Object.entries(cart).map(([id, q]) => ({ item_id: Number(id), qty: q, ...(notes[Number(id)]?.trim() ? { note: notes[Number(id)].trim() } : {}) }));

  const fams = useMemo(() => [...new Set((menu ?? []).map((m) => m.family ?? "أصناف"))], [menu]);
  // بحث وفلاتر في القايمة (طلب جديد / حجز جديد)
  const [qs, setQs] = useState("");
  const [fam, setFam] = useState<string | null>(null);
  const [onlyIn, setOnlyIn] = useState(false);
  const norm = (t: string) => t.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
  // البحث: اللي اسمه بيبدأ بالكلام الأول، بعده اللي فيه كلمة بتبدأ بيه، وبعدين أي اسم فيه الكلام ده
  const rank = (m: Menu) => { const q = norm(qs), n = norm(m.name); if (!q) return 0; if (n.startsWith(q)) return 1; if ((" " + n).includes(" " + q)) return 2; return n.includes(q) ? 3 : 9; };
  const shown = (m: Menu) => (!fam || (m.family ?? "أصناف") === fam) && (!onlyIn || m.available > 0) && (!qs.trim() || rank(m) < 9);
  // بالكيلو: بيزيد ربع ربع، وفيه اختيارات سريعة تمن/ربع/نص/تلت أرباع/كيلو
  const byKg = (m: Menu) => !(m.sold_by === "piece" || m.unit === "قطعة");
  const step1 = (m: Menu) => (byKg(m) ? 0.25 : 1);
  const setQ = (m: Menu, q: number) => setCart((c) => { const n = { ...c }; const v = Math.max(0, Math.round(q * 1000) / 1000); if (v) n[m.item_id] = v; else delete n[m.item_id]; return n; });
  const add = (m: Menu, d: number) => setQ(m, (cart[m.item_id] ?? 0) + d * step1(m));
  const KG: [number, string][] = [[0.125, "تُمن"], [0.25, "ربع"], [0.5, "نص"], [0.75, "٣ أرباع"], [1, "كيلو"]];
  // السلة (للموظف): خصم على كل صنف أو الفاتورة كلها (٪ أو جنيه)، وإلغاء التوصيل
  const [cartOpen, setCartOpen] = useState(false);
  const [lineDisc, setLineDisc] = useState<Record<number, { v: string; pct: boolean }>>({});
  const [inv, setInv] = useState<{ v: string; pct: boolean; why: string }>({ v: "", pct: false, why: "" });
  const [waiveFee, setWaiveFee] = useState(false);
  const lineOff = (m: Menu) => { const d = lineDisc[m.item_id]; const q = cart[m.item_id] ?? 0; if (!d || !Number(d.v)) return 0; const per = d.pct ? (m.price * Number(d.v)) / 100 : Number(d.v); return Math.min(per, m.price) * q; };
  const sub0 = (menu ?? []).reduce((a, m) => a + (cart[m.item_id] ?? 0) * m.price, 0);
  const linesOff = (menu ?? []).filter((m) => cart[m.item_id]).reduce((a, m) => a + lineOff(m), 0);
  const sub = staff ? sub0 - linesOff : sub0;
  const invOff = staff && Number(inv.v) ? Math.min(inv.pct ? (sub * Number(inv.v)) / 100 : Number(inv.v), sub) : 0;
  const count = Object.keys(cart).length;
  const r2 = (n: number) => Math.round(n * 100) / 100;

  if (done) {
    const msg = done.token
      ? `أهلاً ${info.name || ""} 👋\n${done.when ? `حجزك رقم ${done.no} تم تأكيده ليوم ${done.when} ✅` : `طلبك رقم ${done.no} تم تسجيله في باي رسلان ✅`}\nالإجمالي التقريبي: ${f(done.total ?? 0)} ج (النهائي بالوزن الفعلي)\nتابع طلبك من هنا: ${site}/t/${done.token}\nوإذا احتجت أي شيء: ${site}/help`
      : `أهلاً ${info.name || ""} 👋\nجهّزنا لك هذه السلة في باي رسلان 🛒\nافتح الرابط وأكّد طلبك: ${done.link}`;
    return (
      <div className="shopbody">
        <div className="okmsg">{done.token ? (done.when ? `✅ تم تسجيل حجز رقم ${done.no} ليوم ${done.when}` : `✅ تم تسجيل طلب رقم ${done.no} — نزل للفرع على طول`) : "✅ لينك السلة جاهز"}</div>
        <textarea readOnly value={msg} rows={6} style={{ width: "100%", marginTop: 10 }} />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn pri" onClick={() => copy(msg)}>{copied ? "تم النسخ ✓" : "📋 انسخ الرسالة للعميل"}</button>
          {info.phone && <a className="btn" href={`https://wa.me/2${info.phone.replace(/\D/g, "").replace(/^2/, "")}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">افتح واتساب العميل</a>}
          <button className="btn" onClick={() => { setDone(null); setCart({}); setStep("menu"); }}>طلب جديد</button>
        </div>
      </div>
    );
  }

  if (!br) return (
    <div className="shopbody">
      <h2>ساكن فين؟</h2>
      <div className="muted">اختار منطقتك، وهنوريك المتاح في أقرب فرع ليك وسعر التوصيل.</div>
      {!open && <div className="badmsg">الطلبات أونلاين مغلقة الآن</div>}
      {[...new Set(districts.map((d) => d.city))].map((c) => (
        <div key={c}>
          <h3>{c}</h3>
          <div className="tiles">{districts.filter((d) => d.city === c).map((d) => <button key={d.id} className="tile" disabled={!open} onClick={() => setDist(d.id)}><b>{d.name}</b><small>{d.branch ? `توصيل ${d.fee} ج` : "غير مغطّاة بعد"}</small></button>)}</div>
        </div>
      ))}
      {dd && !dd.branch && <div className="badmsg">منطقة {dd.name} غير مغطّاة بعد — قريباً إن شاء الله</div>}
    </div>
  );

  if (step === "info") return (
    <div className="shopbody">
      <button className="btn" onClick={() => setStep("menu")}>→ رجوع للسلة</button>
      <h2>بياناتك</h2>
      <div style={{ display: "grid", gap: 10 }}>
        <input placeholder="الاسم" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
        <input placeholder="رقم الموبايل" inputMode="tel" dir="ltr" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} />
        <div className="muted">المنطقة: <b>{dd?.name}</b></div>
        <input placeholder="العنوان (الشارع ورقم العمارة)" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input placeholder="الدور" value={info.floor} onChange={(e) => setInfo({ ...info, floor: e.target.value })} />
          <input placeholder="الشقة" value={info.apt} onChange={(e) => setInfo({ ...info, apt: e.target.value })} />
        </div>
        <input placeholder="علامة مميزة (بجوار / أمام ماذا)" value={info.landmark} onChange={(e) => setInfo({ ...info, landmark: e.target.value })} />
        {staff
          ? <input placeholder="لينك اللوكيشن من الواتساب (اختياري)" dir="ltr" onChange={(e) => { const x = parseLoc(e.target.value); setPinXY(x); setPinMsg(x ? "📍 تم تحديد المكان من الرابط" : e.target.value ? "هذا الرابط لا يحتوي على مكان" : ""); }} />
          : <button type="button" className="btn" onClick={locate}>📍 حدّد مكاني بالظبط (أسرع في التوصيل)</button>}
        {pinMsg && <div className="muted" style={{ fontSize: 13 }}>{pinMsg}</div>}
        <details>
          <summary className="muted">✂️ تعليمات خاصة لصنف (تقطيع، تتبيلة…)</summary>
          <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
            {(menu ?? []).filter((m) => cart[m.item_id]).map((m) => (
              <label key={m.item_id} className="fld">{m.name} ({cart[m.item_id]} {m.unit})<input value={notes[m.item_id] ?? ""} onChange={(e) => setNotes({ ...notes, [m.item_id]: e.target.value })} placeholder="مثلاً: مكعبات صغيرة، من غير دهن" maxLength={200} /></label>
            ))}
          </div>
        </details>
        <input placeholder="ملاحظة على الطلب كله" value={info.note} onChange={(e) => setInfo({ ...info, note: e.target.value })} />
        {(booking?.on || edit) && (
          <div className="card" style={{ display: "grid", gap: 8 }}>
            {!edit && <div className="row">{([["now", "🚚 وصّله الآن"], ["book", "📅 احجز لميعاد"]] as const).map(([k, l]) => <button key={k} className={mode === k ? "btn pri" : "btn"} onClick={() => setMode(k)}>{l}</button>)}</div>}
            {mode === "book" && (
              <>
                <div className="muted">اختار اليوم</div>
                <div className="row" style={{ gap: 6, overflowX: "auto", flexWrap: "nowrap" }}>{days.map((d) => <button key={d} className={bdate === d ? "btn pri" : "btn"} style={{ flex: "none" }} onClick={() => { setBdate(d); setBslot(""); }}>{dayName(d)}</button>)}</div>
                {bdate && <div className="muted">والميعاد</div>}
                {bdate && !slots && <div className="muted">جارٍ التحميل…</div>}
                {slots && <div className="row" style={{ gap: 6 }}>{slots.map((x) => <button key={x.slot} className={bslot === x.slot ? "btn pri" : "btn"} disabled={!x.ok && !staff} onClick={() => setBslot(x.slot)}>{x.slot}{x.full ? " (مكتمل)" : ""}</button>)}</div>}
                {slots && !slots.some((x) => x.ok) && <div className="muted">لا توجد مواعيد متاحة في هذا اليوم — جرّب يوماً آخر</div>}
              </>
            )}
          </div>
        )}
        <div className="row">{[["cash", "كاش عند الاستلام"], ["card", "فيزا عند الاستلام"], ["instapay", "إنستاباي"], ...(staff ? [["credit", "آجل على حساب الشركة"]] : [])].map(([k, l]) => <button key={k} className={info.pay === k ? "btn pri" : "btn"} onClick={() => setInfo({ ...info, pay: k })}>{l}</button>)}</div>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="row" style={{ justifyContent: "space-between" }}><span>الأصناف (تقريبي)</span><b className="num">{f(sub)}</b></div>
        {staff && linesOff > 0 && <div className="row" style={{ justifyContent: "space-between" }}><span>منها خصم على أصناف</span><b className="num">−{f(linesOff)}</b></div>}
        {invOff > 0 && <div className="row" style={{ justifyContent: "space-between" }}><span>خصم على الفاتورة</span><b className="num">−{f(invOff)}</b></div>}
        <div className="row" style={{ justifyContent: "space-between" }}><span>التوصيل</span><b className="num">{waiveFee ? "ملغي" : f(br.fee)}</b></div>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 18 }}><span>الإجمالي التقريبي</span><b className="num">{f(sub - invOff + (waiveFee ? 0 : br.fee))} ج</b></div>
        <div className="muted" style={{ fontSize: 12.5 }}>{note}</div>
      </div>
      <button className="btn pri" style={{ width: "100%", height: 50, fontSize: 17 }} disabled={pending} onClick={() => start(async () => {
        setErr(null);
        if (mode === "book" && (!bdate || !bslot)) return setErr("اختار يوم وميعاد الحجز");
        if (edit) {
          const r = await editBooking({ token: edit.token, lines: lines(), date: bdate, slot: bslot, address: info.address, note: info.note });
          if (r.ok) { try { await setAddrParts(edit.token, { floor: info.floor, apt: info.apt, landmark: info.landmark }); } catch {} }
          if (!r.ok) return setErr(r.error);
          if (staff) return setDone({ no: edit.no, token: edit.token, total: r.total, when: `${dayName(bdate)} ${bslot}` });
          window.location.href = `/t/${edit.token}`; return;
        }
        if (mode === "book") {
          const r = await bookOrder({ district: dd!.id, ...info, channel: staff?.channel ?? channel, lines: lines(), date: bdate, slot: bslot });
          if (!r.ok) return setErr(r.error);
          await pinIt(r.token);
          if (staff) return setDone({ no: r.no, token: r.token, total: r.total, when: `${dayName(bdate)} ${bslot}` });
          try { const L = JSON.parse(localStorage.getItem("my-orders") ?? "[]") as string[]; localStorage.setItem("my-orders", JSON.stringify([r.token, ...L].slice(0, 20))); } catch {}
          try { localStorage.setItem("rostos-info", JSON.stringify({ name: info.name, phone: info.phone, address: info.address, floor: info.floor, apt: info.apt, landmark: info.landmark, district: dd?.id })); } catch {}
          window.location.href = `/t/${r.token}`; return;
        }
        if (staff) {
          const r = await staffPlace({ district: dd!.id, ...info, channel: staff.channel, lines: lines() });
          if (!r.ok) return setErr(r.error);
          await pinIt(r.token);
          // الخصومات وإلغاء التوصيل بعد ما الطلب يتسجّل (بنفس صلاحيات الفرع وحدودها)
          const prices = (menu ?? []).filter((m) => cart[m.item_id] && lineOff(m) > 0).map((m) => ({ item_id: m.item_id, price: r2(m.price - lineOff(m) / (cart[m.item_id] || 1)) }));
          if (prices.length || invOff > 0 || waiveFee) {
            const a = await staffAdjust({ no: r.no, prices, discount: r2(invOff), why: inv.why || "خصم من خدمة العملاء", waive: waiveFee });
            if (!a.ok) setErr(`تم تسجيل الطلب، لكن الخصم/التوصيل لم يُحفظ: ${a.error}`);
          }
          return setDone({ no: r.no, token: r.token, total: r.total });
        }
        const r = await placeOrder({ district: dd!.id, ...info, channel, lines: lines() });
        if (!r.ok) return setErr(r.error);
        await pinIt(r.token);
        try { const L = JSON.parse(localStorage.getItem("my-orders") ?? "[]") as string[]; localStorage.setItem("my-orders", JSON.stringify([r.token, ...L].slice(0, 20))); } catch {}
        try { localStorage.setItem("rostos-info", JSON.stringify({ name: info.name, phone: info.phone, address: info.address, floor: info.floor, apt: info.apt, landmark: info.landmark, district: dd?.id })); } catch {}
        window.location.href = `/t/${r.token}`;
      })}>{edit ? "احفظ التعديل" : mode === "book" ? (staff ? "سجّل الحجز" : "أكّد الحجز") : staff ? "سجّل الطلب" : "أكّد الطلب"}</button>
      {err && <div className="badmsg" style={{ marginTop: 8 }}>{err}</div>}
    </div>
  );

  return (
    <div className="shopbody">
      {edit && <div className="okmsg">✏️ أنت تعدّل حجز رقم {edit.no} — غيّر الأصناف وكمّل</div>}
      <div className="row" style={{ justifyContent: "space-between" }}><b>التوصيل لـ {dd?.name} <span className="muted" style={{ fontWeight: 400 }}>· فرع {br.name}</span></b>{!edit && !staff && <button className="btn" onClick={() => setDist(null)}>غيّر المنطقة</button>}</div>
      {!menu && <div className="muted">جارٍ التحميل…</div>}
      {menu && !menu.length && <div className="muted">لا توجد أصناف متاحة الآن</div>}
      {menu && menu.length > 0 && (
        <div style={{ position: "sticky", top: 0, zIndex: 5, background: "var(--bg, #fff)", padding: "8px 0", display: "grid", gap: 6 }}>
          <input value={qs} onChange={(e) => setQs(e.target.value)} placeholder="🔎 ابحث عن صنف…" style={{ height: 42 }} />
          <div className="row" style={{ gap: 6, overflowX: "auto", flexWrap: "nowrap" }}>
            <button className={`btn${!fam ? " pri" : ""}`} style={{ height: 32, whiteSpace: "nowrap" }} onClick={() => setFam(null)}>الكل</button>
            {fams.map((fm) => <button key={fm} className={`btn${fam === fm ? " pri" : ""}`} style={{ height: 32, whiteSpace: "nowrap" }} onClick={() => setFam(fam === fm ? null : fm)}>{fm}</button>)}
            <label className="row" style={{ gap: 4, whiteSpace: "nowrap", fontSize: 13 }}><input type="checkbox" checked={onlyIn} onChange={(e) => setOnlyIn(e.target.checked)} /> المتاح فقط</label>
          </div>
        </div>
      )}
      {menu && menu.length > 0 && !(menu ?? []).some(shown) && <div className="muted">لا يوجد صنف بهذا الاسم</div>}
      {qs.trim() && (menu ?? []).some(shown) && (
        <div><h3>نتايج البحث</h3>
          {(menu ?? []).filter(shown).sort((a, b) => rank(a) - rank(b)).map((m) => {
            const q = cart[m.item_id] ?? 0, out = m.available <= 0;
            return (
              <div key={m.item_id} className="shopitem" style={out ? { opacity: 0.45 } : undefined}>
                <div><b>{m.name}</b><div className="muted num">{f(m.price)} ج / {m.unit}</div>{out && <small style={{ color: "var(--bad)" }}>نفد</small>}</div>
                <div style={{ display: "grid", gap: 4, justifyItems: "end" }}>
                  {q ? <div className="qty"><button onClick={() => add(m, -1)}>−</button><b className="num">{q}</b><button onClick={() => add(m, 1)} disabled={out}>+</button></div>
                    : <button className="btn pri" disabled={out} onClick={() => add(m, 1)}>أضف</button>}
                  {byKg(m) && !out && <div className="row" style={{ gap: 3 }}>{KG.map(([v, l]) => <button key={v} className={q === v ? "btn pri" : "btn"} style={{ height: 26, padding: "0 7px", fontSize: 12 }} onClick={() => setQ(m, v)}>{l}</button>)}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!qs.trim() && fams.filter((fm) => (menu ?? []).some((m) => (m.family ?? "أصناف") === fm && shown(m))).map((fm) => (
        <div key={fm}>
          <h3>{fm}</h3>
          {(menu ?? []).filter((m) => (m.family ?? "أصناف") === fm && shown(m)).map((m) => {
            const q = cart[m.item_id] ?? 0, out = m.available <= 0;
            return (
              <div key={m.item_id} className="shopitem" style={out ? { opacity: 0.45 } : undefined}>
                <div><b>{m.name}</b><div className="muted num">{f(m.price)} ج / {m.unit}</div>{out && <small style={{ color: "var(--bad)" }}>نفد</small>}</div>
                <div style={{ display: "grid", gap: 4, justifyItems: "end" }}>
                  {q ? <div className="qty"><button onClick={() => add(m, -1)}>−</button><b className="num">{q}</b><button onClick={() => add(m, 1)} disabled={out}>+</button></div>
                    : <button className="btn pri" disabled={out} onClick={() => add(m, 1)}>أضف</button>}
                  {byKg(m) && !out && <div className="row" style={{ gap: 3 }}>{KG.map(([v, l]) => <button key={v} className={q === v ? "btn pri" : "btn"} style={{ height: 26, padding: "0 7px", fontSize: 12 }} onClick={() => setQ(m, v)}>{l}</button>)}</div>}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      {count > 0 && cartOpen && (
        <div className="card cartsheet" style={{ position: "sticky", bottom: 70, zIndex: 6, display: "grid", gap: 8, maxHeight: "60vh", overflow: "auto", boxShadow: "0 -6px 24px rgba(0,0,0,.15)" }}>
          <div className="row" style={{ justifyContent: "space-between" }}><b>السلة</b><button className="btn" style={{ height: 30 }} onClick={() => setCartOpen(false)}>✕</button></div>
          {(menu ?? []).filter((m) => cart[m.item_id]).map((m) => {
            const q = cart[m.item_id]; const d = lineDisc[m.item_id] ?? { v: "", pct: false };
            return (
              <div key={m.item_id} style={{ borderBottom: "1px solid var(--line, #eee)", paddingBottom: 6, display: "grid", gap: 4 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span><b>{m.name}</b> <span className="muted num">{f(m.price)} ج / {m.unit}</span></span>
                  <span className="row" style={{ gap: 4 }}>
                    <div className="qty"><button onClick={() => add(m, -1)}>−</button><input className="num" value={q} onChange={(e) => setQ(m, Number(e.target.value) || 0)} inputMode="decimal" style={{ width: 54, textAlign: "center" }} /><button onClick={() => add(m, 1)}>+</button></div>
                    <button className="btn" style={{ height: 30 }} title="إزالة الصنف" onClick={() => setQ(m, 0)}>🗑</button>
                  </span>
                </div>
                {byKg(m) && <div className="row" style={{ gap: 3 }}>{KG.map(([v, l]) => <button key={v} className={q === v ? "btn pri" : "btn"} style={{ height: 26, padding: "0 7px", fontSize: 12 }} onClick={() => setQ(m, v)}>{l}</button>)}</div>}
                {staff && (
                  <div className="row" style={{ gap: 4, alignItems: "center", fontSize: 13 }}>
                    خصم على الصنف
                    <input value={d.v} onChange={(e) => setLineDisc({ ...lineDisc, [m.item_id]: { ...d, v: e.target.value } })} inputMode="decimal" dir="ltr" style={{ width: 70, height: 30 }} />
                    <button className={d.pct ? "btn pri" : "btn"} style={{ height: 30 }} onClick={() => setLineDisc({ ...lineDisc, [m.item_id]: { ...d, pct: true } })}>٪</button>
                    <button className={!d.pct ? "btn pri" : "btn"} style={{ height: 30 }} onClick={() => setLineDisc({ ...lineDisc, [m.item_id]: { ...d, pct: false } })}>ج للوحدة</button>
                    {lineOff(m) > 0 && <span className="muted">= {d.pct ? `${f(lineOff(m))} ج` : `${Math.round((lineOff(m) / (m.price * q)) * 100)}٪`} (−{f(lineOff(m))} ج)</span>}
                  </div>
                )}
              </div>
            );
          })}
          {staff && (
            <>
              <div className="row" style={{ gap: 4, alignItems: "center" }}>
                <b style={{ fontSize: 14 }}>خصم على الفاتورة</b>
                <input value={inv.v} onChange={(e) => setInv({ ...inv, v: e.target.value })} inputMode="decimal" dir="ltr" style={{ width: 80, height: 32 }} />
                <button className={inv.pct ? "btn pri" : "btn"} style={{ height: 32 }} onClick={() => setInv({ ...inv, pct: true })}>٪</button>
                <button className={!inv.pct ? "btn pri" : "btn"} style={{ height: 32 }} onClick={() => setInv({ ...inv, pct: false })}>ج</button>
                {invOff > 0 && <span className="muted">= {inv.pct ? `${f(invOff)} ج` : `${r2((invOff / Math.max(sub, 1)) * 100)}٪`}</span>}
                <input value={inv.why} onChange={(e) => setInv({ ...inv, why: e.target.value })} placeholder="سبب الخصم" style={{ flex: 1, minWidth: 120, height: 32 }} />
              </div>
              <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={waiveFee} onChange={(e) => setWaiveFee(e.target.checked)} /> إلغاء رسوم التوصيل ({f(br.fee)} ج)</label>
              <div className="muted" style={{ fontSize: 12 }}>الخصم وإلغاء التوصيل يُحفظان بعد تسجيل الطلب، بصلاحياتك وحدودها.</div>
            </>
          )}
          <div className="row" style={{ justifyContent: "space-between", fontSize: 16 }}><span>الإجمالي التقريبي</span><b className="num">{f(sub - invOff + (waiveFee ? 0 : br.fee))} ج</b></div>
        </div>
      )}
      {count > 0 && (
        <div className="cartbar">
          <button className="btn" style={{ height: "auto", padding: "4px 10px", textAlign: "start" }} onClick={() => setCartOpen(!cartOpen)}><b>🛒 {count} صنف</b> · <span className="num">{f(sub - invOff)} ج</span> <span className="muted" style={{ fontSize: 12 }}>{cartOpen ? "▲" : "▼ التفاصيل"}</span>{sub < br.min_order && <div style={{ fontSize: 12 }}>أقل طلب {br.min_order} ج</div>}</button>
          {staff && <button className="btn" disabled={pending} onClick={() => start(async () => {
            setErr(null);
            const r = await makeCart({ district: dd!.id, lines: lines(), phone: info.phone, name: info.name, address: info.address });
            if (!r.ok) return setErr(r.error);
            setDone({ link: `${site}/order?c=${r.id}` });
          })}>🔗 أرسل رابط السلة</button>}
          <button className="btn pri" disabled={sub < br.min_order} onClick={() => setStep("info")}>كمّل الطلب</button>
        </div>
      )}
    </div>
  );
}
