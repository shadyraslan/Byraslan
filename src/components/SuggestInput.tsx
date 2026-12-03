"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type S = { label: string; sub?: string | null; value: string; id: number };

/** خانة بحث بتطلّع اقتراحات وانت بتكتب (عملاء / طلبات / أصناف). اختيار اقتراح بيحط قيمته وبيبعت الفورم */
export default function SuggestInput({ name, kind, defaultValue = "", placeholder, autoFocus, dir, inputMode, required, submit = true, style, onPick }:
  { name: string; kind: "customer" | "order" | "item"; defaultValue?: string; placeholder?: string; autoFocus?: boolean; dir?: string; inputMode?: "text" | "tel" | "numeric";
    required?: boolean; submit?: boolean; style?: React.CSSProperties; onPick?: (s: S) => void }) {
  const [v, setV] = useState(defaultValue);
  const [list, setList] = useState<S[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const ref = useRef<HTMLInputElement>(null);
  const typed = useRef(false);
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
        onChange={(e) => { typed.current = true; setV(e.target.value); }}
        onFocus={() => list.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && hi >= 0) { e.preventDefault(); pick(list[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }} style={{ width: "100%" }} />
      {open && list.length > 0 && (
        <span role="listbox" style={{ position: "absolute", insetInline: 0, top: "100%", zIndex: 50, background: "var(--card, #fff)", border: "1.5px solid var(--line, #ddd)", borderRadius: 10, marginTop: 4, boxShadow: "0 8px 24px rgba(0,0,0,.12)", maxHeight: 320, overflowY: "auto", display: "block" }}>
          {list.map((s, i) => (
            <span key={`${s.id}-${i}`} role="option" aria-selected={i === hi} onMouseDown={(e) => { e.preventDefault(); pick(s); }} onMouseEnter={() => setHi(i)}
              style={{ display: "block", padding: "8px 12px", cursor: "pointer", background: i === hi ? "var(--sunk, #f3f3f0)" : undefined, textAlign: "start" }}>
              <b style={{ fontWeight: 600 }}>{s.label}</b>{s.sub ? <span className="muted" style={{ fontSize: 12, marginInlineStart: 8 }} dir="auto">{s.sub}</span> : null}
            </span>))}
        </span>
      )}
    </span>
  );
}
