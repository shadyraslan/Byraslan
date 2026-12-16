"use client";
import { useState } from "react";
import { savePrice, savePriceAll } from "./actions";

type It = { id: number; name: string; unit: string };
type Loc = { id: string; name: string };
type St = "ok" | "bad" | "warn" | "";

/** «موحّد»: خانة واحدة تتكتب لكل الفروع. «لكل فرع»: خانة لكل فرع. الحفظ أول ما تخرج من الخانة (أو Enter). */
export default function PriceGrid({ items, locs, prices, canEdit, channel, mode }: { items: It[]; locs: Loc[]; prices: Record<string, number>; canEdit: boolean; channel: "direct" | "app"; mode: "one" | "each" }) {
  const [st, setSt] = useState<Record<string, St>>({});
  const [warn, setWarn] = useState<Record<string, string>>({});
  const [val, setVal] = useState<Record<string, number>>(prices);
  const mark = (k: string, r: { ok: boolean; warn?: string; error?: string }) => {
    setSt((s) => ({ ...s, [k]: !r.ok ? "bad" : r.warn ? "warn" : "ok" }));
    setWarn((x) => ({ ...x, [k]: r.ok ? r.warn ?? "" : r.error ?? "لم يُحفظ" }));
  };
  const save = async (it: number, loc: string, v: string) => {
    const k = `${it}|${loc}`;
    if (String(val[k] ?? "") === v.trim()) return;
    const r = await savePrice(it, loc, v, channel);
    mark(k, r.ok ? { ok: true, warn: r.warn } : { ok: false, error: r.error });
    if (r.ok && r.v != null) setVal((x) => ({ ...x, [k]: r.v as number }));
  };
  const saveAll = async (it: number, v: string, was: string) => {
    if (v.trim() === was || !v.trim()) return;
    const r = await savePriceAll(it, v, channel);
    mark(`${it}|*`, r.ok ? { ok: true, warn: r.warn } : { ok: false, error: r.error });
    if (r.ok) setVal((x) => ({ ...x, ...Object.fromEntries(locs.map((l) => [`${it}|${l.id}`, Number(v)])) }));
  };
  const style = (k: string) => ({ width: 96, height: 34, textAlign: "center" as const, borderColor: st[k] === "ok" ? "var(--good)" : st[k] === "bad" ? "var(--bad)" : st[k] === "warn" ? "#f59e0b" : undefined, borderWidth: st[k] ? 2 : undefined });
  const enter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } };

  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <table>
        <thead><tr><th>الصنف</th>{mode === "one" ? <th style={{ textAlign: "center" }}>السعر (كل الفروع)</th> : locs.map((l) => <th key={l.id} style={{ textAlign: "center" }}>{l.name}</th>)}</tr></thead>
        <tbody>
          {items.map((it) => {
            const vs = locs.map((l) => val[`${it.id}|${l.id}`]).filter((x) => x != null) as number[];
            const same = vs.length === locs.length && vs.every((x) => x === vs[0]);
            const k = `${it.id}|*`;
            return (
              <tr key={it.id}>
                <td><b>{it.name}</b> <span className="muted" style={{ fontSize: 12 }}>ج/{it.unit}</span></td>
                {mode === "one" ? (
                  <td style={{ textAlign: "center" }}>
                    <input defaultValue={same ? vs[0] : ""} placeholder={!vs.length ? "بدون سعر" : same ? "" : `مختلف ${Math.min(...vs)}–${Math.max(...vs)}`} disabled={!canEdit} inputMode="decimal" dir="ltr"
                      onKeyDown={enter} onBlur={(e) => saveAll(it.id, e.target.value, same ? String(vs[0]) : "")} style={style(k)} />
                    {warn[k] && <div style={{ fontSize: 11, color: st[k] === "bad" ? "var(--bad)" : "#b45309", fontWeight: 700 }}>⚠️ {warn[k]}</div>}
                    {!same && vs.length > 0 && !st[k] && <div style={{ fontSize: 11 }} className="muted">الفروع مختلفة — اكتب سعراً لتوحيده</div>}
                  </td>
                ) : locs.map((l) => {
                  const kk = `${it.id}|${l.id}`;
                  return (
                    <td key={l.id} style={{ textAlign: "center" }}>
                      <input defaultValue={val[kk] ?? ""} disabled={!canEdit} inputMode="decimal" dir="ltr" onKeyDown={enter} onBlur={(e) => save(it.id, l.id, e.target.value)} style={style(kk)} />
                      {warn[kk] && <div style={{ fontSize: 11, color: st[kk] === "bad" ? "var(--bad)" : "#b45309", fontWeight: 700 }}>⚠️ {warn[kk]}</div>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {!items.length && <tr><td colSpan={locs.length + 1} className="muted">لا توجد أصناف.</td></tr>}
        </tbody>
      </table>
      <div className="note">السعر يُحفظ بمجرد الخروج من الخانة (أو Enter)، ويصبح الإطار أخضر عند الحفظ، وبرتقالياً إذا كان أقل من تكلفة الصنف (يُحفظ، ويصل تنبيه للحسابات). «السعر الموحّد» يُكتب لكل الفروع مرة واحدة. كل تغيير يُسجَّل في سجل الأسعار.</div>
    </div>
  );
}
