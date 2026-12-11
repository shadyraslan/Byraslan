"use client";
import { useState } from "react";

type P = { id: string; grp: string; label: string };

/** اختيار صلاحيات بمربعات: كل مجموعة ليها «الكل»، واللي الموظف واخدها خلاص مابتظهرش */
export default function PermPicker({ perms, have }: { perms: P[]; have: string[] }) {
  const left = perms.filter((p) => !have.includes(p.id));
  const grps = [...new Set(left.map((p) => p.grp))];
  const [on, setOn] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const tog = (id: string) => setOn((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  if (!left.length) return <div className="muted">واخد كل الصلاحيات.</div>;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {on.map((id) => <input key={id} type="hidden" name="perm" value={id} />)}
      {grps.map((g) => {
        const L = left.filter((p) => p.grp === g);
        const all = L.every((p) => on.includes(p.id));
        const some = L.some((p) => on.includes(p.id));
        return (
          <div key={g} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "6px 10px" }}>
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <label className="row" style={{ gap: 6, cursor: "pointer", flex: 1 }}>
                <input type="checkbox" checked={all} ref={(el) => { if (el) el.indeterminate = some && !all; }}
                  onChange={() => setOn((x) => (all ? x.filter((y) => !L.some((p) => p.id === y)) : [...new Set([...x, ...L.map((p) => p.id)])]))} style={{ width: 18, height: 18 }} />
                <b>{g}</b> <span className="muted">({L.filter((p) => on.includes(p.id)).length}/{L.length})</span>
              </label>
              <button type="button" className="btn" style={{ height: 28 }} onClick={() => setOpen(open === g ? null : g)}>{open === g ? "اقفل" : "اختار"}</button>
            </div>
            {open === g && (
              <div style={{ display: "grid", gap: 4, marginTop: 6, paddingInlineStart: 26 }}>
                {L.map((p) => (
                  <label key={p.id} className="row" style={{ gap: 6, cursor: "pointer" }}>
                    <input type="checkbox" checked={on.includes(p.id)} onChange={() => tog(p.id)} style={{ width: 16, height: 16 }} /> {p.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="row" style={{ gap: 8, alignItems: "end" }}>
        <label className="fld">لحد (اختياري)<input type="date" name="until" /></label>
        <label className="fld">حد المبلغ (اختياري)<input name="max_amount" inputMode="decimal" style={{ width: 110 }} /></label>
        <button className="btn pri" disabled={!on.length}>اديله المختار ({on.length})</button>
      </div>
    </div>
  );
}
