"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type S = { label: string; sub?: string | null; value: string; id: number };

/** خانة بحث بتطلّع اقتراحات وانت بتكتب (عملاء / طلبات / أصناف). اختيار اقتراح بيحط قيمته وبيبعت الفورم */
export default function SuggestInput({ name, kind, defaultValue = "", placeholder, autoFocus, dir, inputMode, required, submit = true, style, onPick, onType }:
  { name: string; kind: "customer" | "order" | "item"; defaultValue?: string; placeholder?: string; autoFocus?: boolean; dir?: string; inputMode?: "text" | "tel" | "numeric";
    required?: boolean; submit?: boolean; style?: React.CSSProperties; onPick?: (s: S) => void; onType?: (v: string) => void }) {
  const [v, setV] = useState(defaultValue);
  const [list, setList] = useState<S[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const ref = useRef<HTMLInputElement>(null);
  const typed = useRef(false);
  // القايمة بتتحط «fixed» فوق كل حاجة عشان متتقصّش جوه كارت أو جدول، وبعرض كفاية يبان فيه الاسم كامل
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const place = () => { const r = ref.current?.getBoundingClientRect(); if (r) { const w = Math.min(Math.max(r.width, 340), window.innerWidth - 16); setBox({ top: r.bottom + 4, left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)), width: w }); } };
  useEffect(() => {
    if (!open) return;
    place();
    const f = () => place();
    window.addEventListener("scroll", f, true); window.addEventListener("resize", f);
    return () => { window.removeEventListener("scroll", f, true); window.removeEventListener("resize", f); };
  }, [open, list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!typed.current) return;
    const q = v.trim();
    if (!q) { setList([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabaseBrowser().rpc("search_suggest", { p_kind: kind, p_q: q });
      setList((data ?? []) as S[]); setOpen(true); setHi(-1);
    }, 180);
    return () => clearTimeout(t);
  }, [v, kind]);
  const pick = (s: S) => {
    setV(s.value); setOpen(false); typed.current = false; onPick?.(s);
    if (submit) setTimeout(() => ref.current?.form?.requestSubmit(), 0);
  };
  return (
    <span style={{ position: "relative", display: "block", ...style }}>
      <input ref={ref} name={name} value={v} placeholder={placeholder} autoFocus={autoFocus} dir={dir} inputMode={inputMode} required={required} autoComplete="off"
        onChange={(e) => { typed.current = true; setV(e.target.value); onType?.(e.target.value); }}
        onFocus={() => list.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && hi >= 0) { e.preventDefault(); pick(list[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }} style={{ width: "100%" }} />
      {open && list.length > 0 && (
        <span role="listbox" style={{ position: "fixed", top: box?.top ?? 0, left: box?.left ?? 0, width: box?.width ?? 340, zIndex: 1000, background: "var(--card, #fff)", border: "1.5px solid var(--line, #ddd)", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.18)", maxHeight: "min(420px, 60vh)", overflowY: "auto", display: "block" }}>
          {list.map((s, i) => (
            <span key={`${s.id}-${i}`} role="option" aria-selected={i === hi} onMouseDown={(e) => { e.preventDefault(); pick(s); }} onMouseEnter={() => setHi(i)}
              style={{ display: "block", padding: "9px 12px", cursor: "pointer", background: i === hi ? "var(--sunk, #f3f3f0)" : undefined, textAlign: "start", whiteSpace: "normal", lineHeight: 1.5, borderBottom: "1px solid var(--line, #eee)" }}>
              <b style={{ fontWeight: 600 }}>{s.label}</b>{s.sub ? <span className="muted" style={{ fontSize: 12.5, display: "block" }} dir="auto">{s.sub}</span> : null}
            </span>))}
        </span>
      )}
    </span>
  );
}
