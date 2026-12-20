"use client";
import { useState } from "react";
import Link from "next/link";
import { setMarketPrice } from "./actions";

export type Row = { barcode: string; name: string; unit: string | null; item_id: number | null; item_name: string | null; app_min: number | null; app_max: number | null; mk: Record<string, { p: number; d: string }> | null };
const f = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
type Cell = { p: number; d: string } | undefined;

/** شيت المقارنة: جاسمين بتكتب سعر كل ماركت في خانته، وبيتحفظ أول ما تسيب الخانة */
export default function Grid({ rows, stores, today, edit }: { rows: Row[]; stores: string[]; today: string; edit: boolean }) {
  const [cells, setCells] = useState<Record<string, Cell>>(() => {
    const o: Record<string, Cell> = {};
    rows.forEach((r) => stores.forEach((s) => { o[`${r.barcode}|${s}`] = r.mk?.[s]; }));
    return o;
  });
  const [state, setState] = useState<Record<string, "save" | "ok" | string>>({});

  const save = async (bc: string, s: string, raw: string) => {
    const k = `${bc}|${s}`; const cur = cells[k];
    const v = raw.trim() === "" ? null : Number(raw.replace(/[^\d.]/g, ""));
    if (v !== null && (!Number.isFinite(v) || v <= 0)) { setState((x) => ({ ...x, [k]: "رقم غلط" })); return; }
    if ((v ?? null) === (cur?.p ?? null) && cur?.d === today) return;
    if (v === null && !cur) return;
    setState((x) => ({ ...x, [k]: "save" }));
    const r = await setMarketPrice(bc, s, v);
    if ("error" in r && r.error) { setState((x) => ({ ...x, [k]: r.error as string })); return; }
    setCells((x) => ({ ...x, [k]: v === null ? undefined : { p: v, d: today } }));
    setState((x) => ({ ...x, [k]: "ok" }));
  };
  // «نفس الأسعار»: كل أسعار الصف القديمة تتأكد بتاريخ النهارده
  const confirmRow = async (r: Row) => {
    for (const s of stores) { const c = cells[`${r.barcode}|${s}`]; if (c && c.d !== today) await save(r.barcode, s, String(c.p)); }
  };

  const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, whiteSpace: "nowrap", fontSize: 12.5 };
  return (
    <div className="card" style={{ overflow: "auto", maxHeight: "75vh", padding: 0 }}>
      <table style={{ fontSize: 13 }}>
        <thead><tr>
          <th style={th}>الباركود</th><th style={{ ...th, minWidth: 220, insetInlineStart: 0, zIndex: 3 }}>الصنف</th><th style={th}>الوحدة</th>
          <th style={{ ...th, background: "#F5C800", color: "#121212" }}>بيراسلان</th>
          {stores.map((s) => <th key={s} style={th}>{s}</th>)}
          <th style={th}>سعر التكلفة</th><th style={th}>الفرق</th><th style={th}>النسبة</th><th style={th}>الرصيد</th>
          {edit && <th style={th}></th>}
        </tr></thead>
        <tbody>{rows.map((r) => {
          const vals = stores.map((s) => cells[`${r.barcode}|${s}`]?.p).filter((v): v is number => v != null);
          const lo = vals.length ? Math.min(...vals) : null;
          const old = stores.some((s) => { const c = cells[`${r.barcode}|${s}`]; return c && c.d !== today; });
          return (
            <tr key={r.barcode}>
              <td className="num" style={{ fontSize: 12 }}>{r.barcode}</td>
              <td style={{ position: "sticky", insetInlineStart: 0, background: "var(--card, #fff)", zIndex: 1 }}>{r.item_id ? <Link href={`/items/${r.item_id}`}>{r.item_name ?? r.name}</Link> : <>{r.name} <span className="muted" style={{ fontSize: 11 }}>· مش عندنا</span></>}</td>
              <td style={{ fontSize: 12 }}>{r.unit ?? ""}</td>
              <td className="num" style={{ fontWeight: 700, background: "color-mix(in srgb,#F5C800 14%,transparent)" }}>{r.app_min == null ? "—" : r.app_min === r.app_max ? f(r.app_min) : `${f(r.app_min)}–${f(r.app_max!)}`}</td>
              {stores.map((s) => {
                const k = `${r.barcode}|${s}`; const c = cells[k]; const st = state[k];
                const color = c && c.p === lo ? "#15803d" : c && c.d !== today ? "#94a3b8" : undefined;
                if (!edit) return <td key={s} className="num" title={c ? `بتاريخ ${c.d}` : ""} style={{ color, fontWeight: c && c.p === lo ? 700 : undefined }}>{c ? f(c.p) : ""}</td>;
                return (
                  <td key={s} style={{ padding: 2 }}>
                    <input key={`${k}-${c?.p ?? ""}-${c?.d ?? ""}`} defaultValue={c ? String(c.p) : ""} inputMode="decimal" dir="ltr"
                      title={st && st !== "ok" && st !== "save" ? st : c ? (c.d === today ? "اتكتب النهارده" : `آخر سعر بتاريخ ${c.d}`) : ""}
                      onBlur={(e) => save(r.barcode, s, e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                      style={{ width: 70, height: 30, padding: "0 6px", textAlign: "center", fontWeight: c && c.p === lo ? 700 : 400, color,
                        borderColor: st === "ok" ? "#16a34a" : st === "save" ? "#F5C800" : st ? "#dc2626" : undefined }} />
                  </td>
                );
              })}
              <td className="muted">—</td><td className="muted">—</td><td className="muted">—</td><td className="muted">—</td>
              {edit && <td>{old && <button type="button" className="btn" style={{ height: 28, fontSize: 12, whiteSpace: "nowrap" }} onClick={() => confirmRow(r)} title="الأسعار الرمادي لسه زي ما هي النهارده">✓ نفس الأسعار</button>}</td>}
            </tr>
          );
        })}
        {!rows.length && <tr><td colSpan={9 + stores.length} className="muted">مفيش أصناف</td></tr>}</tbody>
      </table>
    </div>
  );
}
