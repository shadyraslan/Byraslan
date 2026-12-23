"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetchAll";

type Row = { item_id: number; name: string; unit: string; qty: number };
type U = { id: number; loc: string; loc_name: string; name: string; kind: "fridge" | "freezer"; linked: boolean; active: boolean; updated: string | null; items: Row[] };
type It = { id: number; name: string; unit: string };
const err = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");
const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
const ago = (s: string | null) => (s ? new Date(s).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "ما اتعدّتش لسه");

/** رصيد كل ثلاجة وفريزر لوحدها */
export default function Cold({ locs, manage, count }: { locs: { id: string; name: string }[]; manage: boolean; count: boolean; see: boolean }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [loc, setLoc] = useState<string>("");
  const [units, setUnits] = useState<U[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [add, setAdd] = useState({ loc: locs[0]?.id ?? "", name: "", kind: "fridge" as "fridge" | "freezer" });
  const [edit, setEdit] = useState<U | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [items, setItems] = useState<It[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("cold_report", { p_loc: loc || null });
    if (error) return setMsg(err(error));
    setUnits((data ?? []) as U[]);
  }, [sb, loc]);
  useEffect(() => { load(); }, [load]);

  const saveUnit = async (u: Partial<U> & { id?: number }) => {
    const { error } = await sb.rpc("cold_unit_save", { p_id: u.id ?? null, p_loc: u.loc ?? add.loc, p_name: u.name ?? add.name, p_kind: u.kind ?? add.kind, p_active: u.active ?? true });
    if (error) return setMsg(err(error));
    setMsg("✓ اتحفظ"); if (!u.id) setAdd({ ...add, name: "" }); load();
  };
  const startCount = async (u: U) => {
    setEdit(u); setRows(u.items.map((r) => ({ ...r }))); setQ("");
    if (!items.length) { const { data } = await fetchAll<It>((a, b) => sb.from("items").select("id,name,unit").eq("active", true).is("deleted_at", null).order("name").order("id").range(a, b)); setItems(data); }
  };
  const hits = useMemo(() => { const ws = norm(q).split(" ").filter(Boolean); if (!ws.length) return []; return items.filter((i) => ws.every((w) => norm(i.name).includes(w)) && !rows.some((r) => r.item_id === i.id)).slice(0, 8); }, [q, items, rows]);
  const saveCount = async () => {
    if (!edit) return;
    const { error } = await sb.rpc("cold_count_save", { p_unit: edit.id, p_rows: rows.filter((r) => r.qty > 0).map((r) => ({ item_id: r.item_id, qty: r.qty })) });
    if (error) return setMsg(err(error));
    setEdit(null); setMsg("✓ رصيد الثلاجة اتحدّث"); load();
  };

  const groups = units.reduce<Record<string, U[]>>((g, u) => { (g[u.loc_name] ??= []).push(u); return g; }, {});

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 1100 }}>
      <div className="row" style={{ alignItems: "center", gap: 10 }}>
        <h1 style={{ margin: 0, flex: 1 }}>الثلاجات والفريزرات</h1>
        <select value={loc} onChange={(e) => setLoc(e.target.value)} style={{ width: 200 }}>
          <option value="">كل الأماكن</option>
          {locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>
      {msg && <div className="okmsg">{msg}</div>}

      {manage && (
        <div className="card row" style={{ gap: 8, alignItems: "end" }}>
          <label className="fld">المكان<select value={add.loc} onChange={(e) => setAdd({ ...add, loc: e.target.value })}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="fld" style={{ flex: 1 }}>الاسم<input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} placeholder="مثلاً: ثلاجة الفراخ الكبيرة" /></label>
          <label className="fld">النوع<select value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value as "fridge" | "freezer" })}><option value="fridge">ثلاجة</option><option value="freezer">فريزر</option></select></label>
          <button className="btn pri" onClick={() => saveUnit({})}>＋ ضيف</button>
        </div>
      )}

      {Object.entries(groups).map(([ln, list]) => (
        <div key={ln} style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: "6px 0 0" }}>{ln}</h2>
          {list.map((u) => {
            const total = u.items.reduce((s, r) => s + Number(r.qty), 0);
            return (
              <div key={u.id} className="card" style={{ opacity: u.active ? 1 : 0.5 }}>
                <div className="row" style={{ alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 22 }}>{u.kind === "freezer" ? "🧊" : "❄️"}</span>
                  {manage ? <input defaultValue={u.name} onBlur={(e) => e.target.value.trim() !== u.name && saveUnit({ ...u, name: e.target.value })} style={{ fontWeight: 700, flex: 1, minWidth: 180 }} /> : <b style={{ flex: 1 }}>{u.name}</b>}
                  <span className="muted" style={{ fontSize: 12.5 }}>{u.items.length} صنف · {Math.round(total * 100) / 100} وحدة · {u.linked ? "من حركة المخزون" : `آخر عدّ: ${ago(u.updated)}`}</span>
                  {manage && <select value={u.kind} onChange={(e) => saveUnit({ ...u, kind: e.target.value as "fridge" | "freezer" })} style={{ width: 100 }}><option value="fridge">ثلاجة</option><option value="freezer">فريزر</option></select>}
                  {manage && <button className="btn" onClick={() => saveUnit({ ...u, active: !u.active })}>{u.active ? "وقّفها" : "رجّعها"}</button>}
                  {count && !u.linked && u.active && <button className="btn pri" onClick={() => startCount(u)}>عدّ الثلاجة</button>}
                  <button className="btn" onClick={() => setOpen({ ...open, [u.id]: !open[u.id] })}>{open[u.id] ? "اخفي" : "الأصناف"}</button>
                </div>
                {open[u.id] && (
                  <table style={{ marginTop: 8 }}><thead><tr><th>الصنف</th><th>الكمية</th></tr></thead><tbody>
                    {u.items.map((r) => <tr key={r.item_id}><td>{r.name}</td><td className="num">{r.qty} {r.unit}</td></tr>)}
                    {!u.items.length && <tr><td colSpan={2} className="muted">فاضية</td></tr>}
                  </tbody></table>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {!units.length && <div className="card muted">مفيش ثلاجات متسجّلة هنا{manage ? " — ضيف من فوق" : ""}</div>}

      {edit && (
        <div onClick={() => setEdit(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ width: "min(640px, 100%)", maxHeight: "90vh", overflow: "auto", display: "grid", gap: 10 }}>
            <b style={{ fontSize: 17 }}>عدّ {edit.name} — {edit.loc_name}</b>
            <div className="muted" style={{ fontSize: 13 }}>اكتب اللي موجود جوّه الثلاجة دلوقتي. أي صنف مش في القايمة بيتحسب صفر.</div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ضيف صنف: اكتب اسمه" />
            {hits.map((h) => <button key={h.id} className="btn" style={{ justifyContent: "flex-start" }} onClick={() => { setRows([...rows, { item_id: h.id, name: h.name, unit: h.unit, qty: 0 }]); setQ(""); }}>＋ {h.name}</button>)}
            <table><thead><tr><th>الصنف</th><th>الكمية</th><th></th></tr></thead><tbody>
              {rows.map((r, i) => (
                <tr key={r.item_id}><td>{r.name}</td>
                  <td><input value={r.qty || ""} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 } : x)))} inputMode="decimal" style={{ width: 100 }} /> {r.unit}</td>
                  <td><button className="btn" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</button></td></tr>
              ))}
              {!rows.length && <tr><td colSpan={3} className="muted">ضيف الأصناف اللي في الثلاجة</td></tr>}
            </tbody></table>
            <div className="row" style={{ gap: 8 }}><button className="btn pri" onClick={saveCount}>احفظ العدّ</button><button className="btn" onClick={() => setEdit(null)}>إلغاء</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
