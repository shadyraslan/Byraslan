"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type It = { id: number; name: string; unit: string };
type Line = { item: It; qty: string };
const day = (s: string) => new Date(s).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** طلب يدوي من الفرع: الأصناف والكمية ويوم العربية */
export default function Manual({ locs, items }: { locs: { id: string; name: string }[]; items: It[] }) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [loc, setLoc] = useState(locs[0]?.id ?? "");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState("");
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<[string, boolean] | null>(null);

  useEffect(() => {
    if (!loc) return;
    setSlots(null); setSlot("");
    sb.rpc("branch_order_slots", { p_loc: loc, p_days: 21 }).then(({ data }) => { const s = (data ?? []) as string[]; setSlots(s); setSlot(s[0] ?? ""); });
  }, [loc]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useMemo(() => (q.trim().length < 2 ? [] : items.filter((i) => i.name.includes(q.trim()) && !lines.some((l) => l.item.id === i.id)).slice(0, 8)), [q, items, lines]);

  const send = async () => {
    setMsg(null);
    const L = lines.map((l) => ({ item_id: l.item.id, qty: Number(l.qty) }));
    if (!slot) return setMsg(["اختر موعد العربية", true]);
    if (!L.length) return setMsg(["أضف صنفاً واحداً على الأقل", true]);
    if (L.some((l) => !(l.qty > 0))) return setMsg(["اكتب كمية لكل صنف", true]);
    setBusy(true);
    const { error } = await sb.rpc("branch_order_add", { p_loc: loc, p_trip_at: slot, p_lines: L, p_note: note });
    setBusy(false);
    if (error) return setMsg([error.message.replace(/^.*?ERROR:\s*/, ""), true]);
    setMsg([`تم تسجيل الطلب — على عربية ${day(slot)}`, false]);
    setLines([]); setNote(""); router.refresh();
  };

  if (!locs.length) return <div className="card muted">لا يوجد فرع في صلاحيتك.</div>;
  return (
    <div className="card" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
      <h2 style={{ margin: 0 }}>طلب يدوي من الفرع</h2>
      <div className="muted" style={{ marginTop: -6 }}>للطلبات الزيادة عن العادي (عزومة، عرض، طلبية عميل). الكمية تُضاف فوق ما يحسبه النظام، وتدخل خطة الإنتاج وقائمة تحميل عربية اليوم الذي تختاره.</div>
      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        <label className="fld" style={{ flex: 1, minWidth: 180 }}>الفرع
          <select value={loc} onChange={(e) => setLoc(e.target.value)}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        </label>
        <label className="fld" style={{ flex: 2, minWidth: 240 }}>موعد العربية
          <select value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!slots?.length}>
            {slots === null ? <option>جارٍ التحميل…</option> : !slots.length ? <option value="">لا توجد مواعيد عربيات لهذا الفرع</option> : slots.map((s) => <option key={s} value={s}>{day(s)}</option>)}
          </select>
        </label>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <b>الأصناف</b>
        {lines.map((l, i) => (
          <div key={l.item.id} className="row" style={{ gap: 8, flexWrap: "nowrap", alignItems: "center" }}>
            <span style={{ flex: 1 }}>{l.item.name}</span>
            <input value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} inputMode="decimal" dir="ltr" placeholder="الكمية" style={{ width: 100 }} />
            <span className="muted" style={{ width: 50 }}>{l.item.unit}</span>
            <button className="btn" style={{ height: 32 }} onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="إزالة">✕</button>
          </div>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 أضف منتجاً — اكتب اسمه" />
        {found.length > 0 && (
          <div style={{ display: "grid", gap: 4 }}>
            {found.map((i) => <button key={i.id} className="btn" style={{ justifyContent: "flex-start", height: 34 }} onClick={() => { setLines([...lines, { item: i, qty: "" }]); setQ(""); }}>＋ {i.name} <span className="muted">({i.unit})</span></button>)}
          </div>
        )}
      </div>

      <label className="fld">سبب الطلب
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: عزومة يوم الخميس، عرض نهاية الأسبوع" />
      </label>
      <button className="btn pri" disabled={busy} onClick={send}>{busy ? "جارٍ التسجيل…" : "✓ سجّل الطلب"}</button>
      {msg && <div className={msg[1] ? "badmsg" : "okmsg"}>{msg[0]}</div>}
    </div>
  );
}
