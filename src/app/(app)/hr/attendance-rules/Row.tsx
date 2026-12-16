"use client";
import { useState } from "react";
import { saveRule } from "./actions";

export type Staff = { id: string; name: string; job: string | null; home_loc: string | null; shift_start: string | null; rest_day: number | null;
  hours_mode: "fixed" | "flex"; flex_hours: number | null; place_mode: "branch" | "places" | "any"; places: string[];
  home_ok: boolean; home_lat: number | null; home_lng: number | null; home_radius: number; home_days: number[] | null; saved: boolean };
type Loc = { id: string; name: string };
const DN = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];

export default function Row({ s, locs, dayHours, edit }: { s: Staff; locs: Loc[]; dayHours: number; edit: boolean }) {
  const [hm, setHm] = useState(s.hours_mode);
  const [pm, setPm] = useState(s.place_mode);
  const [home, setHome] = useState(s.home_ok);
  const ln = (id: string | null) => locs.find((l) => l.id === id)?.name ?? "—";
  return (
    <form action={saveRule} id={`u-${s.id}`} className="card" style={{ display: "grid", gap: 10, marginBottom: 10 }}>
      <input type="hidden" name="user" value={s.id} /><input type="hidden" name="name" value={s.name} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><b>{s.name}</b> <span className="muted">{[s.job, s.home_loc && `فرعه: ${ln(s.home_loc)}`].filter(Boolean).join(" · ")}</span></div>
        {!s.saved && <span className="muted" style={{ fontSize: 12.5 }}>لسه على الافتراضي</span>}
      </div>
      <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10 }}>
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <b style={{ minWidth: 70 }}>⏰ المواعيد</b>
          <label className="chip-r"><input type="radio" name="hours_mode" value="fixed" checked={hm === "fixed"} onChange={() => setHm("fixed")} /> ثابتة{s.shift_start ? ` (من ${s.shift_start})` : ""}</label>
          <label className="chip-r"><input type="radio" name="hours_mode" value="flex" checked={hm === "flex"} onChange={() => setHm("flex")} /> مرنة</label>
          {hm === "flex" && <label className="row" style={{ gap: 6, alignItems: "center" }}>يكمّل<input name="flex_hours" type="number" step="0.5" min="1" max="16" defaultValue={s.flex_hours ?? dayHours} style={{ width: 70 }} dir="ltr" />ساعة في اليوم</label>}
        </div>
        {hm === "flex" && <div className="muted" style={{ fontSize: 12.5 }}>يحضر في أي وقت ومفيش عليه تأخير. لو مشي قبل ما يكمّل الساعات بيتحسب انصراف بدري، واللي يزيد إضافي.</div>}
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <b style={{ minWidth: 70 }}>📍 يحضر من</b>
          <label className="chip-r"><input type="radio" name="place_mode" value="branch" checked={pm === "branch"} onChange={() => setPm("branch")} /> فرعه بس ({ln(s.home_loc)})</label>
          <label className="chip-r"><input type="radio" name="place_mode" value="places" checked={pm === "places"} onChange={() => setPm("places")} /> فروع معيّنة</label>
          <label className="chip-r"><input type="radio" name="place_mode" value="any" checked={pm === "any"} onChange={() => setPm("any")} /> من أي مكان</label>
        </div>
        {pm === "places" && <div className="row" style={{ gap: "4px 14px" }}>{locs.map((l) => <label key={l.id} className="row" style={{ gap: 4, alignItems: "center" }}><input type="checkbox" name="places" value={l.id} defaultChecked={s.places.includes(l.id) || (!s.places.length && l.id === s.home_loc)} />{l.name}</label>)}</div>}
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <b style={{ minWidth: 70 }}>🏠 البيت</b>
          <label className="chip-r"><input type="checkbox" name="home_ok" value="1" checked={home} onChange={(e) => setHome(e.target.checked)} /> مسموح يحضر من البيت</label>
        </div>
        {home && (
          <div style={{ display: "grid", gap: 8, paddingInlineStart: 78 }}>
            <label className="fld">مكان البيت (من جوجل مابس: كليك يمين على البيت وانسخ الأرقام)<input name="home_geo" defaultValue={s.home_lat != null ? `${s.home_lat}, ${s.home_lng}` : ""} placeholder="31.2346, 29.9590" dir="ltr" /></label>
            <label className="row" style={{ gap: 6, alignItems: "center" }}>النطاق<input name="home_radius" type="number" min="20" max="2000" defaultValue={s.home_radius} style={{ width: 80 }} dir="ltr" />متر</label>
            <div className="row" style={{ gap: "4px 12px", alignItems: "center" }}><span className="muted">أيام البيت (سيبها فاضية = أي يوم):</span>{DN.map((d, i) => <label key={i} className="row" style={{ gap: 4, alignItems: "center" }}><input type="checkbox" name="home_days" value={i} defaultChecked={!!s.home_days?.includes(i)} />{d}</label>)}</div>
          </div>
        )}
        {edit && <div><button className="btn pri">احفظ</button></div>}
      </fieldset>
    </form>
  );
}
