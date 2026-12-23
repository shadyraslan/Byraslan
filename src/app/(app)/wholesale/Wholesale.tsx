"use client";
import "../projects/pm.css";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { wh } from "./actions";

export type Cust = { id: number; name: string; phone: string; address: string; note: string; active: boolean };
export type Prod = { id: number; name: string; unit: string; sold_by: string | null };
export type Order = { id: number; no: number; customer_id: number; deliver_on: string; status: string; note: string; total: number; created_at: string; delivered_at: string | null;
  wholesale_lines: { item_id: number; qty: number; price: number }[] };
type Line = { item: number; qty: string; price: string };

const ST: Record<string, [string, string]> = { draft: ["مسودة", ""], confirmed: ["متأكدة — في خطة الإنتاج", "blue"], delivered: ["تم التسليم", "good"], cancelled: ["تم الإلغاء", "bad"] };
const today = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
const dd = (d: string) => { const t = today(); const df = Math.round((Date.parse(d) - Date.parse(t)) / 864e5); return df === 0 ? "اليوم" : df === 1 ? "غداً" : df === -1 ? "أمس" : `${d.slice(8, 10)}/${d.slice(5, 7)}`; };
const n = (x: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(x);

/** طلبيات الجملة: الطلبيات (الجاية / اتسلّمت) + طلبية جديدة + العملاء */
type MAcc = { id: number; code: string; name: string };
export default function Wholesale({ custs, orders, prods, have, edit, bal, accs, canPay, canRev }: { custs: Cust[]; orders: Order[]; prods: Prod[]; have: Record<number, number>; edit: boolean;
  bal: Record<number, number>; accs: MAcc[]; canPay: boolean; canRev: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [tab, setTab] = useState<"open" | "new" | "done" | "custs">("open");
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  const [editing, setEditing] = useState<Order | null>(null);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), toast.err ? 6000 : 2500); return () => clearTimeout(id); }, [toast]);
  const act = (fn: string, args: Record<string, unknown>, ok: string, after?: (d: unknown) => void) => start(async () => {
    const r = await wh(fn, args);
    if (r.err) return setToast({ t: r.err, err: true });
    setToast({ t: ok }); after?.(r.data); router.refresh();
  });
  const cname = (id: number) => custs.find((c) => c.id === id)?.name ?? "—";
  const pname = (id: number) => prods.find((p) => p.id === id);
  const open = orders.filter((o) => ["draft", "confirmed"].includes(o.status));
  const done = orders.filter((o) => !["draft", "confirmed"].includes(o.status)).sort((a, b) => (b.delivered_at ?? b.created_at).localeCompare(a.delivered_at ?? a.created_at));

  const card = (o: Order) => {
    const late = o.status === "confirmed" && o.deliver_on < today();
    const ok = o.wholesale_lines.every((l) => (have[l.item_id] ?? 0) + 0.0005 >= Number(l.qty));
    return (
      <div key={o.id} className="box" style={{ borderInlineStart: `4px solid ${late ? "var(--bad)" : o.status === "confirmed" ? "#3b82f6" : "var(--line)"}` }}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="sp"><b style={{ fontSize: 16 }}>{cname(o.customer_id)}</b> <span className="sub">#{o.no}</span>
            <div className="row" style={{ marginTop: 4 }}>
              <span className={`tag ${ST[o.status][1]}`}>{ST[o.status][0]}</span>
              <span className={`tag${late ? " bad" : o.deliver_on === today() ? " warn" : ""}`}>🚚 {dd(o.deliver_on)}{late ? " — متأخرة" : ""}</span>
              {o.total > 0 && <span className="tag">{n(Number(o.total))} ج</span>}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          {o.wholesale_lines.map((l, i) => {
            const p = pname(l.item_id); const h = have[l.item_id] ?? 0;
            return (
              <div key={i} className="row" style={{ padding: "4px 0", borderBottom: "1px dashed var(--line)" }}>
                <span className="sp">{p?.name ?? l.item_id}</span>
                <b className="num">{n(Number(l.qty))} {p?.unit}</b>
                {o.status === "confirmed" && <span className={`tag ${h + 0.0005 >= Number(l.qty) ? "good" : "bad"}`}>جاهز {n(h)}</span>}
              </div>
            );
          })}
        </div>
        {o.note && <div className="sub" style={{ marginTop: 6 }}>📝 {o.note}</div>}
        {edit && ["draft", "confirmed"].includes(o.status) && (
          <div className="row" style={{ marginTop: 10 }}>
            {o.status === "confirmed" && <button className="b g sm" disabled={busy || !ok} title={ok ? "" : "الجاهز في المصنع غير كافٍ"} onClick={() => confirm(`تسلّم طلبية #${o.no}؟ ستُسحب العلب من مخازن المصنع`) && act("wh_order_deliver", { p_id: o.id }, "تم التسليم ✓")}>🚚 سلّم</button>}
            <button className="b sm" onClick={() => { setEditing(o); setTab("new"); }}>✏️ عدّل</button>
            <button className="b r sm" disabled={busy} onClick={() => confirm("تلغي الطلبية؟") && act("wh_order_cancel", { p_id: o.id }, "تم الإلغاء")}>الغي</button>
            {!ok && o.status === "confirmed" && <span className="sub">الجاهز ما زال غير كافٍ — هي في خطة الإنتاج</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="pm">
      <div className="hd">
        <div><h1>طلبيات الجملة</h1><div className="sub">الطلبية المؤكدة تدخل خطة الإنتاج قبل موعدها، والتسليم يسحب العلب من مخازن المصنع</div></div>
        {edit && <button className="b y" onClick={() => { setEditing(null); setTab("new"); }}>＋ طلبية</button>}
      </div>
      <div className="chips">
        <button className={`chip${tab === "open" ? " on" : ""}`} onClick={() => setTab("open")}>الجاية <span className="n">{open.length}</span></button>
        {edit && <button className={`chip${tab === "new" ? " on" : ""}`} onClick={() => setTab("new")}>{editing ? `تعديل #${editing.no}` : "طلبية جديدة"}</button>}
        <button className={`chip${tab === "done" ? " on" : ""}`} onClick={() => setTab("done")}>تم تسليمها / إلغاؤها <span className="n">{done.length}</span></button>
        <button className={`chip${tab === "custs" ? " on" : ""}`} onClick={() => setTab("custs")}>العملاء <span className="n">{custs.length}</span></button>
        <Link className="chip" href="/production/plan">🏭 خطة الإنتاج</Link>
      </div>

      {tab === "open" && (open.length ? <div className="grid">{open.map(card)}</div> : <div className="box empty"><b>لا توجد طلبيات قادمة</b>{edit && <button className="b y" style={{ marginTop: 10 }} onClick={() => setTab("new")}>＋ طلبية جديدة</button>}</div>)}
      {tab === "done" && (done.length ? <div className="grid">{done.map(card)}</div> : <div className="box empty">لا يوجد شيء بعد.</div>)}
      {tab === "new" && edit && <OrderForm key={editing?.id ?? "new"} o={editing} custs={custs.filter((c) => c.active)} prods={prods} have={have} busy={busy}
        onSave={(args) => act("wh_order_save", args, editing ? "تم التعديل" : "تم تسجيل الطلبية — ودخلت خطة الإنتاج", () => { setEditing(null); setTab("open"); })}
        onNewCust={() => setTab("custs")} />}
      {tab === "custs" && <Custs custs={custs} edit={edit} busy={busy} save={(args, ok) => act("wh_customer_save", args, ok)} bal={bal} accs={accs} canPay={canPay} canRev={canRev} act={act} />}
      {toast && <div className={`toast${toast.err ? " err" : ""}`}>{toast.t}</div>}
    </div>
  );
}

function OrderForm({ o, custs, prods, have, busy, onSave, onNewCust }: { o: Order | null; custs: Cust[]; prods: Prod[]; have: Record<number, number>; busy: boolean;
  onSave: (a: Record<string, unknown>) => void; onNewCust: () => void }) {
  const [cust, setCust] = useState(o?.customer_id ? String(o.customer_id) : "");
  const [day, setDay] = useState(o?.deliver_on ?? "");
  const [note, setNote] = useState(o?.note ?? "");
  const [lines, setLines] = useState<Line[]>(o ? o.wholesale_lines.map((l) => ({ item: l.item_id, qty: String(l.qty), price: String(l.price || "") })) : []);
  const [q, setQ] = useState("");
  const L = q ? prods.filter((p) => p.name.includes(q) && !lines.some((l) => l.item === p.id)).slice(0, 20) : [];
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const save = (status: string) => onSave({ p_id: o?.id ?? null, p_customer: Number(cust) || null, p_deliver_on: day || null, p_note: note,
    p_lines: lines.map((l) => ({ item: l.item, qty: Number(l.qty) || 0, price: Number(l.price) || 0 })), p_status: status });
  return (
    <>
      <div className="box" style={{ display: "grid", gap: 10 }}>
        <label className="f">العميل
          {custs.length ? <select value={cust} onChange={(e) => setCust(e.target.value)}><option value="">اختار العميل</option>{custs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            : <button className="b" onClick={onNewCust}>＋ ضيف أول عميل جملة</button>}
        </label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <label className="f" style={{ flex: 1 }}>موعد التسليم<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
          <label className="f" style={{ flex: 2 }}>ملاحظة<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: التسليم الساعة ٨ الصبح" /></label>
        </div>
      </div>
      <div className="box">
        <h3>الأصناف {total > 0 && <span className="tag">الإجمالي {n(total)} ج</span>}</h3>
        {lines.map((l, i) => {
          const p = prods.find((x) => x.id === l.item);
          return (
            <div key={l.item} className="it" style={{ cursor: "default", flexWrap: "wrap" }}>
              <div className="sp" style={{ minWidth: 150 }}><b>{p?.name}</b><div className="sub" style={{ fontSize: 12 }}>جاهز في المصنع {n(have[l.item] ?? 0)} {p?.unit}</div></div>
              <input value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} placeholder={`الكمية (${p?.unit ?? ""})`} inputMode="decimal" style={{ width: 110 }} />
              <input value={l.price} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="السعر" inputMode="decimal" style={{ width: 90 }} />
              <button className="b ghost sm" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button>
            </div>
          );
        })}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 ضيف منتج — اكتب اسمه" style={{ marginTop: 8 }} />
        {L.length > 0 && <div className="people" style={{ marginTop: 6 }}>{L.map((p) => <div key={p.id} className="person" onClick={() => { setLines([...lines, { item: p.id, qty: "", price: "" }]); setQ(""); }}><b className="sp">{p.name}</b><span className="sub">{p.unit}</span></div>)}</div>}
        {!prods.length && <div className="sub">لا توجد منتجات مصنع مسجّلة — أضفها من «الوصفات» (قالب الإكسل) أو من الأصناف.</div>}
      </div>
      <div className="row" style={{ position: "sticky", bottom: 12, zIndex: 30 }}>
        <button className="b" disabled={busy} onClick={() => save("draft")}>حفظ مسودة</button>
        <button className="b y sp" style={{ minHeight: 54, fontSize: 16 }} disabled={busy || !cust || !day || !lines.length} onClick={() => save("confirmed")}>✓ أكّد الطلبية (تدخل خطة الإنتاج)</button>
      </div>
    </>
  );
}

type StLine = { day: string; k: string; id: number; no: number; debit: number; credit: number; acc: string | null; note: string | null; rev: boolean };
function Statement({ c, accs, canPay, canRev, busy, act, onClose }: { c: Cust; accs: MAcc[]; canPay: boolean; canRev: boolean; busy: boolean;
  act: (fn: string, args: Record<string, unknown>, ok: string, after?: (d: unknown) => void) => void; onClose: () => void }) {
  const [st, setSt] = useState<{ balance: number; lines: StLine[] } | null>(null);
  const [amt, setAmt] = useState(""); const [acc, setAcc] = useState(""); const [day, setDay] = useState(""); const [note, setNote] = useState("");
  const load = () => wh("wh_statement", { p_cust: c.id }).then((r) => setSt(r.data as { balance: number; lines: StLine[] }));
  useEffect(() => { load(); }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  let run = 0;
  return (
    <div className="box" style={{ display: "grid", gap: 8 }}>
      <div className="row" style={{ justifyContent: "space-between" }}><h3>كشف حساب {c.name}</h3><button className="b" onClick={onClose}>إغلاق</button></div>
      {st && <b style={{ fontSize: 18, color: st.balance > 0 ? "var(--bad)" : undefined }}>عليه {n(st.balance)} ج</b>}
      <div style={{ overflowX: "auto" }}>
        <table><thead><tr><th>اليوم</th><th>البيان</th><th>عليه</th><th>دفع</th><th>الرصيد</th><th></th></tr></thead>
          <tbody>{st?.lines.map((l) => { if (!l.rev) run += Number(l.debit) - Number(l.credit); return (
            <tr key={l.k + l.id} style={l.rev ? { textDecoration: "line-through", opacity: 0.55 } : undefined}>
              <td>{l.day}</td><td>{l.k === "invoice" ? `فاتورة طلبية #${l.no}` : `تحصيل #${l.no} في ${l.acc}`}{l.note ? <div className="sub">{l.note}</div> : null}</td>
              <td>{Number(l.debit) ? n(Number(l.debit)) : ""}</td><td>{Number(l.credit) ? n(Number(l.credit)) : ""}</td><td>{n(run)}</td>
              <td>{l.k === "pay" && !l.rev && canRev && <button className="b" disabled={busy} onClick={() => { const why = window.prompt("سبب عكس التحصيل؟"); if (why) act("wh_pay_reverse", { p_id: l.id, p_note: why }, "تم العكس", () => load()); }}>اعكس</button>}</td>
            </tr>); })}
            {st && !st.lines.length && <tr><td colSpan={6} className="sub">لا توجد حركة بعد</td></tr>}
          </tbody></table>
      </div>
      {canPay && (
        <div className="row" style={{ alignItems: "end" }}>
          <input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="المبلغ اللي اتحصّل" inputMode="decimal" style={{ width: 150 }} />
          <select value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">دخل فين؟</option>{accs.map((a) => <option key={a.id} value={a.id}>{a.code}</option>)}</select>
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة" style={{ flex: 1 }} />
          <button className="b y" disabled={busy || !(Number(amt) > 0) || !acc} onClick={() => act("wh_pay", { p_cust: c.id, p_amount: Number(amt), p_account: Number(acc), p_day: day || null, p_note: note }, "تم تسجيل التحصيل — واتسجّل في الحسابات", () => { setAmt(""); setNote(""); load(); })}>سجّل التحصيل</button>
        </div>
      )}
      <div className="sub">الفاتورة بتتعمل لوحدها وقت التسليم: الوزن اللي اتسلّم فعلاً × سعر الطلبية.</div>
    </div>
  );
}

function Custs({ custs, edit, busy, save, bal, accs, canPay, canRev, act }: { custs: Cust[]; edit: boolean; busy: boolean; save: (a: Record<string, unknown>, ok: string) => void;
  bal: Record<number, number>; accs: MAcc[]; canPay: boolean; canRev: boolean; act: (fn: string, args: Record<string, unknown>, ok: string, after?: (d: unknown) => void) => void }) {
  const [f, setF] = useState({ id: null as number | null, name: "", phone: "", address: "", note: "", active: true });
  const [stc, setStc] = useState<Cust | null>(null);
  return (
    <>
      {stc && <Statement key={stc.id} c={stc} accs={accs} canPay={canPay} canRev={canRev} busy={busy} act={act} onClose={() => setStc(null)} />}
      <div className="box">
        {custs.map((c) => (
          <div key={c.id} className="it" style={{ opacity: c.active ? 1 : 0.5 }}>
            <div className="sp" style={{ cursor: edit ? "pointer" : "default" }} onClick={() => edit && setF({ ...c })}><b>{c.name}</b><div className="sub">{[c.phone, c.address].filter(Boolean).join(" — ")}</div></div>
            {!c.active && <span className="tag">موقوف</span>}
            <span className="tag" style={{ color: (bal[c.id] ?? 0) > 0 ? "var(--bad)" : undefined }}>عليه {n(bal[c.id] ?? 0)} ج</span>
            <button className="b" onClick={() => setStc(c)}>كشف الحساب</button>
          </div>
        ))}
        {!custs.length && <div className="empty">لا يوجد عملاء جملة بعد.</div>}
      </div>
      {edit && (
        <div className="box" style={{ display: "grid", gap: 8 }}>
          <h3>{f.id ? "تعديل عميل" : "＋ عميل جملة جديد"}</h3>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="اسم العميل (الماركت)" />
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="الموبايل" inputMode="tel" />
            <input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="العنوان" />
          </div>
          <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="ملاحظة (طريقة الدفع، المسؤول…)" />
          {f.id && <label className="row"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} style={{ width: "auto", minHeight: 0 }} /> شغال</label>}
          <div className="row">
            <button className="b y" disabled={busy} onClick={() => { save({ p_id: f.id, p_name: f.name, p_phone: f.phone, p_address: f.address, p_note: f.note, p_active: f.active }, f.id ? "تم الحفظ" : "تمت إضافة العميل"); setF({ id: null, name: "", phone: "", address: "", note: "", active: true }); }}>حفظ</button>
            {f.id && <button className="b" onClick={() => setF({ id: null, name: "", phone: "", address: "", note: "", active: true })}>جديد</button>}
          </div>
        </div>
      )}
    </>
  );
}
