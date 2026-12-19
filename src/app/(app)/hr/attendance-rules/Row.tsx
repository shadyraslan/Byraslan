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
  const box = { display: "grid", gap: 8, alignContent: "start", border: "1.5px solid var(--line)", borderRadius: 14, padding: 10 } as const;
  return (
    <form action={saveRule} id={`u-${s.id}`} className="card" style={{ display: "grid", gap: 10, marginBottom: 10 }}>
      <input type="hidden" name="user" value={s.id} /><input type="hidden" name="name" value={s.name} />
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div><b>{s.name}</b> <span className="muted">{[s.job, s.home_loc && `فرعه: ${ln(s.home_loc)}`].filter(Boolean).join(" · ")}</span>{!s.saved && <span className="muted" style={{ fontSize: 12 }}> · لسه على الافتراضي</span>}</div>
        {edit && <button className="btn pri" style={{ height: 34 }}>احفظ</button>}
      </div>
      <fieldset disabled={!edit} className="ar-grid">
        <div style={box}>
          <b>⏰ المواعيد</b>
          <div className="row" style={{ gap: 6 }}>
            <label className="chip-r"><input type="radio" name="hours_mode" value="fixed" checked={hm === "fixed"} onChange={() => setHm("fixed")} /> ثابتة{s.shift_start ? ` (من ${s.shift_start})` : ""}</label>
            <label className="chip-r"><input type="radio" name="hours_mode" value="flex" checked={hm === "flex"} onChange={() => setHm("flex")} /> مرنة</label>
          </div>
          {hm === "flex" && <>
            <label className="row" style={{ gap: 6, alignItems: "center" }}>يكمّل<input name="flex_hours" type="number" step="0.5" min="1" max="16" defaultValue={s.flex_hours ?? dayHours} style={{ width: 70 }} dir="ltr" />ساعة في اليوم</label>
            <div className="muted" style={{ fontSize: 12 }}>يحضر في أي وقت ومفيش تأخير — إلا لو حددتله ميعاد اليوم من «الورديات». يمشي قبل ما يكمّل بموافقة مسؤول بس، والناقص رصيد ساعات بيتسدّ من الإضافي.</div>
          </>}
        </div>
        <div style={box}>
          <b>📍 يحضر من</b>
          <div className="row" style={{ gap: 6 }}>
            <label className="chip-r"><input type="radio" name="place_mode" value="branch" checked={pm === "branch"} onChange={() => setPm("branch")} /> فرعه بس{s.home_loc ? ` (${ln(s.home_loc)})` : ""}</label>
            <label className="chip-r"><input type="radio" name="place_mode" value="places" checked={pm === "places"} onChange={() => setPm("places")} /> فروع معيّنة</label>
            <label className="chip-r"><input type="radio" name="place_mode" value="any" checked={pm === "any"} onChange={() => setPm("any")} /> أي مكان</label>
          </div>
          {pm === "branch" && !s.home_loc && <div style={{ color: "var(--bad)", fontSize: 12 }}>مالوش فرع متحدد — حدده من «الموظفين والصلاحيات» ← مكان الشغل</div>}
          {pm === "places" && <div className="row" style={{ gap: "4px 12px" }}>{locs.map((l) => <label key={l.id} className="row" style={{ gap: 4, alignItems: "center" }}><input type="checkbox" name="places" value={l.id} defaultChecked={s.places.includes(l.id) || (!s.places.length && l.id === s.home_loc)} />{l.name}</label>)}</div>}
        </div>
        <div style={box}>
          <b>🏠 البيت</b>
          <label className="chip-r" style={{ justifySelf: "start" }}><input type="checkbox" name="home_ok" value="1" checked={home} onChange={(e) => setHome(e.target.checked)} /> مسموح من البيت</label>
          {home && <>
            <input name="home_geo" defaultValue={s.home_lat != null ? `${s.home_lat}, ${s.home_lng}` : ""} placeholder="مكان البيت: 31.2346, 29.9590" dir="ltr" title="من جوجل مابس: كليك يمين على البيت وانسخ الأرقام" />
            <label className="row" style={{ gap: 6, alignItems: "center" }}>النطاق<input name="home_radius" type="number" min="20" max="2000" defaultValue={s.home_radius} style={{ width: 80 }} dir="ltr" />متر</label>
            <div className="row" style={{ gap: "4px 10px", alignItems: "center" }}><span className="muted" style={{ fontSize: 12 }}>أيام البيت (فاضي = أي يوم):</span>{DN.map((d, i) => <label key={i} className="row" style={{ gap: 3, alignItems: "center", fontSize: 13 }}><input type="checkbox" name="home_days" value={i} defaultChecked={!!s.home_days?.includes(i)} />{d}</label>)}</div>
          </>}
        </div>
      </fieldset>
    </form>
  );
}
