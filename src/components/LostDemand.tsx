"use client";
import { useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type It = { id: number; name: string };
const norm = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

/** «طلب مفقود»: عميل طلب حاجة مش عندنا — بيتسجّل عشان نعرف أكتر حاجات الناس عايزاها ومش لاقياها */
export default function LostDemand({ source, loc, items = [], style }: { source: "pos" | "cs"; loc?: string | null; items?: It[]; style?: React.CSSProperties }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [item, setItem] = useState<It | null>(null);
  const [qty, setQty] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hits = useMemo(() => {
    const ws = norm(text).split(" ").filter(Boolean);
    if (!ws.length || item) return [];
    return items.filter((i) => { const n = norm(i.name); return ws.every((w) => n.includes(w)); }).slice(0, 6);
  }, [text, items, item]);

  const save = async () => {
    setMsg(null);
    if (!item && text.trim().length < 2) return setMsg("اكتب العميل طلب إيه");
    setBusy(true);
    const { error } = await sb.rpc("lost_demand_log", { p_source: source, p_loc: loc ?? null, p_item: item?.id ?? null, p_text: item ? item.name : text.trim(), p_qty: Number(qty) || null, p_phone: phone || null, p_note: note || null });
    setBusy(false);
    if (error) return setMsg(error.message.replace(/^.*?ERROR:\s*/, ""));
    setText(""); setItem(null); setQty(""); setPhone(""); setNote(""); setMsg("✓ اتسجّل");
    setTimeout(() => { setOpen(false); setMsg(null); }, 900);
  };

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} style={style} title="عميل طلب حاجة مش عندنا">📝 طلب مفقود</button>
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ width: "min(460px, 100%)", display: "grid", gap: 10 }}>
            <b style={{ fontSize: 17 }}>📝 طلب مفقود</b>
            <div className="muted" style={{ fontSize: 13 }}>العميل طلب حاجة مش موجودة عندنا أو خلصت؟ سجّلها هنا.</div>
            {item ? (
              <div className="row" style={{ gap: 8 }}><b style={{ flex: 1 }}>{item.name}</b><button type="button" className="btn" onClick={() => setItem(null)}>غيّر</button></div>
            ) : (
              <>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="العميل طلب إيه؟ (اسم الصنف أو وصفه)" autoFocus />
                {hits.map((h) => <button type="button" key={h.id} className="btn" style={{ justifyContent: "flex-start" }} onClick={() => setItem(h)}>{h.name} <span className="muted" style={{ fontSize: 12 }}>(موجود عندنا بس خلص)</span></button>)}
              </>
            )}
            <div className="row" style={{ gap: 8 }}>
              <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ""))} placeholder="الكمية (اختياري)" inputMode="decimal" style={{ flex: 1 }} />
              <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="موبايل العميل (اختياري)" inputMode="tel" dir="ltr" style={{ flex: 1 }} />
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة (اختياري) — مثلاً: ماركة معينة" />
            {msg && <div style={{ fontWeight: 700 }}>{msg}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn pri" onClick={save} disabled={busy}>سجّل</button>
              <button type="button" className="btn" onClick={() => setOpen(false)}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
