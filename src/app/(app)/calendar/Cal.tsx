"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { MONTHS, WEEK, addDays, dayLabel, time12, ymd } from "@/lib/when";

type It = { d: string; tm: string | null; kind: "todo" | "task" | "deliverable" | "shift" | "off" | "leave"; id: number | null; title: string; sub: string | null; done: boolean; project_id: number | null; late: boolean };
type Und = { id: number; title: string; sub: string | null; d: string | null; tm: string | null; late: boolean };
type F = { id: number | null; title: string; note: string; day: string; time: string };
const IC: Record<It["kind"], string> = { todo: "☐", task: "🔧", deliverable: "📦", shift: "🕘", off: "☕", leave: "✈️" };
const err = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");
const Y = "#F5C800", K = "#0D0D0D";
const empty = (day = ""): F => ({ id: null, title: "", note: "", day, time: "" });

/** تقويمي ومهامي: مهامي + مهام المشاريع + ورديتي وراحتي وإجازاتي */
export default function Cal() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(ymd(new Date()));
  const [items, setItems] = useState<It[]>([]);
  const [und, setUnd] = useState<Und[]>([]);
  const [f, setF] = useState<F | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("my_calendar", { p_from: ymd(month), p_to: ymd(new Date(month.getFullYear(), month.getMonth() + 1, 0)) });
    if (error) return setMsg(err(error));
    setItems(data.items ?? []); setUnd(data.undated ?? []);
  }, [sb, month]);
  useEffect(() => { load(); }, [load]);

  const y = month.getFullYear(), m = month.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 1) % 7, n = new Date(y, m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => ymd(new Date(y, m, i + 1)))];
  while (cells.length % 7) cells.push(null);
  const today = ymd(new Date());
  const byDay = (d: string) => items.filter((x) => x.d === d);

  const toggle = async (id: number, done: boolean) => { const { error } = await sb.rpc("todo_done", { p_id: id, p_done: done }); if (error) setMsg(err(error)); load(); };
  const edit = async (id: number) => {
    const { data, error } = await sb.from("todos").select("title,note,due_day,due_time").eq("id", id).single();
    if (error) return setMsg(err(error));
    setF({ id, title: data.title, note: data.note ?? "", day: data.due_day ?? "", time: data.due_time?.slice(0, 5) ?? "" });
  };
  const save = async () => {
    if (!f) return; setBusy(true);
    const { error } = await sb.rpc("todo_save", { p_id: f.id, p_title: f.title, p_note: f.note, p_day: f.day || null, p_time: f.day && f.time ? f.time : null, p_msg: null });
    setBusy(false);
    if (error) return setMsg(err(error));
    setF(null); setMsg(null); load();
  };
  const remove = async () => { if (!f?.id || !confirm("تمسح المهمة؟")) return; const { error } = await sb.rpc("todo_remove", { p_id: f.id }); if (error) return setMsg(err(error)); setF(null); load(); };

  const row = (x: It, i: number) => {
    const info = ["shift", "off", "leave"].includes(x.kind);
    return (
      <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: "1px solid #eee" }}>
        {x.kind === "todo" && x.id ? <input type="checkbox" checked={x.done} onChange={() => toggle(x.id!, !x.done)} style={{ width: 18, height: 18, accentColor: Y }} /> : <span style={{ width: 22, textAlign: "center" }}>{IC[x.kind]}</span>}
        <div style={{ flex: 1, cursor: info ? "default" : "pointer" }} onClick={() => (x.kind === "todo" && x.id ? edit(x.id) : null)}>
          {x.project_id && !info ? <Link href={`/projects/${x.project_id}`} style={{ fontWeight: 700, color: K }}>{x.title}</Link>
            : <b style={{ fontWeight: info ? 400 : 700, textDecoration: x.done ? "line-through" : "none", color: x.done ? "#999" : K }}>{x.title}</b>}
          {x.sub && <div className="muted" style={{ fontSize: 12.5 }}>{x.sub}</div>}
        </div>
        {x.kind === "todo" && x.tm ? <b style={{ fontSize: 13, color: x.late ? "#dc2626" : K }}>{time12(x.tm)}</b> : x.late ? <b style={{ fontSize: 12, color: "#dc2626" }}>متأخرة</b> : null}
      </div>
    );
  };

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 1100 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h1 style={{ margin: 0, flex: 1 }}>تقويمي ومهامي</h1>
        <button className="btn" style={{ background: Y, color: K, fontWeight: 800, border: 0 }} onClick={() => setF(empty(sel))}>＋ مهمة</button>
      </div>
      {msg && <div className="err">{msg}</div>}

      {f && (
        <div className="card" style={{ display: "grid", gap: 10, border: `2px solid ${Y}` }}>
          <b>{f.id ? "تعديل المهمة" : "مهمة جديدة"}</b>
          <input className="input" placeholder="المهمة" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus />
          <textarea className="input" placeholder="ملاحظة (اختياري)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={2} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 10, font: "inherit", background: "var(--sunk)", color: "var(--ink)" }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {[["", "من غير ميعاد"], [today, "النهارده"], [ymd(addDays(new Date(), 1)), "بكرة"]].map(([k, t]) => (
              <button key={t} className="btn" onClick={() => setF({ ...f, day: k, time: k ? f.time : "" })} style={f.day === k ? { background: K, color: Y } : undefined}>{t}</button>
            ))}
            <input type="date" className="input" style={{ width: 170 }} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
            {f.day && <input type="time" className="input" style={{ width: 130 }} step={900} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />}
          </div>
          <div className="muted" style={{ fontSize: 12.5 }}>{f.day ? (f.time ? "هتفكّرك قبلها بساعة وفي ميعادها" : "هتظهر في قايمة مهام الصبح اليوم ده") : "هتفضل في قايمة «من غير ميعاد» لحد ما تخلّصها"}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" disabled={busy || f.title.trim().length < 2} onClick={save} style={{ background: K, color: Y, fontWeight: 800 }}>{f.id ? "احفظ" : "ضيف"}</button>
            <button className="btn" onClick={() => setF(null)}>إلغاء</button>
            {f.id && <button className="btn" onClick={remove} style={{ color: "#dc2626", marginInlineStart: "auto" }}>امسح</button>}
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }} className="cal-grid">
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <button className="btn" onClick={() => setMonth(new Date(y, m - 1, 1))}>›</button>
            <b style={{ fontSize: 17 }}>{MONTHS[m]} {y}</b>
            <button className="btn" onClick={() => setMonth(new Date(y, m + 1, 1))}>‹</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
            {WEEK.map((w) => <div key={w} className="muted" style={{ textAlign: "center", fontSize: 12 }}>{w}</div>)}
            {cells.map((c, i) => {
              if (!c) return <div key={i} />;
              const its = byDay(c); const open = its.filter((x) => ["todo", "task", "deliverable"].includes(x.kind) && !x.done);
              const off = its.some((x) => x.kind === "off" || x.kind === "leave");
              return (
                <button key={i} onClick={() => setSel(c)} style={{ minHeight: 70, borderRadius: 10, border: c === today ? `2px solid ${Y}` : "1px solid #eee", background: c === sel ? Y : off ? "#f6f6f3" : "#fff", padding: 6, textAlign: "start", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2 }}>
                  <b style={{ fontSize: 13, color: off && c !== sel ? "#999" : K }}>{Number(c.slice(8))}</b>
                  {open.slice(0, 2).map((x, j) => <span key={j} style={{ fontSize: 10.5, background: c === sel ? K : "#FFF6CC", color: c === sel ? Y : K, borderRadius: 4, padding: "0 4px", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{x.title}</span>)}
                  {open.length > 2 && <span style={{ fontSize: 10.5 }}>+{open.length - 2}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ display: "grid", gap: 16 }}>
          <div className="card">
            <b style={{ fontSize: 16 }}>{dayLabel(sel)}</b>
            {byDay(sel).length === 0 ? <div className="muted" style={{ padding: "10px 0" }}>مفيش حاجة اليوم ده</div> : byDay(sel).map(row)}
          </div>
          {und.length > 0 && (
            <div className="card">
              <b style={{ fontSize: 16 }}>من غير ميعاد أو فات ميعادها</b>
              {und.map((u) => (
                <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: "1px solid #eee" }}>
                  <input type="checkbox" onChange={() => toggle(u.id, true)} style={{ width: 18, height: 18, accentColor: Y }} />
                  <div style={{ flex: 1, cursor: "pointer" }} onClick={() => edit(u.id)}><b>{u.title}</b>{u.sub && <div className="muted" style={{ fontSize: 12.5 }}>{u.sub}</div>}</div>
                  {u.d && <b style={{ fontSize: 12, color: "#dc2626" }}>{dayLabel(u.d)}</b>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`@media (max-width: 800px) { .cal-grid { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  );
}
