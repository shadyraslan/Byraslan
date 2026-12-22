"use client";
import { useState } from "react";
import { saveRule, addPlace, removePlace } from "./actions";

export type Staff = { id: string; name: string; job: string | null; home_loc: string | null; shift_start: string | null; rest_day: number | null;
  hours_mode: "fixed" | "flex"; flex_hours: number | null; place_mode: "branch" | "places" | "any" | "pilot" | "free"; places: string[]; free_pending?: boolean;
  extra: { id: number; name: string; lat: number; lng: number; radius: number }[]; saved: boolean };
type Loc = { id: string; name: string };

export default function Row({ s, locs, dayHours, edit }: { s: Staff; locs: Loc[]; dayHours: number; edit: boolean }) {
  const [hm, setHm] = useState(s.hours_mode);
  const [pm, setPm] = useState(s.place_mode);
  const ln = (id: string | null) => locs.find((l) => l.id === id)?.name ?? "—";
  const box = { display: "grid", gap: 8, alignContent: "start", border: "1.5px solid var(--line)", borderRadius: 14, padding: 10 } as const;
  return (
    <div id={`u-${s.id}`} className="card" style={{ display: "grid", gap: 10, marginBottom: 10 }}>
      <form action={saveRule} style={{ display: "grid", gap: 10 }}>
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
              <label className="chip-r"><input type="radio" name="place_mode" value="any" checked={pm === "any"} onChange={() => setPm("any")} /> فرع أو مكان متسجّل ليه</label>
              <label className="chip-r"><input type="radio" name="place_mode" value="free" checked={pm === "free"} onChange={() => setPm("free")} /> 🚚 من أي مكان خالص</label>
              <label className="chip-r"><input type="radio" name="place_mode" value="pilot" checked={pm === "pilot"} onChange={() => setPm("pilot")} /> 🛵 طيار</label>
            </div>
            {pm === "branch" && !s.home_loc && <div style={{ color: "var(--bad)", fontSize: 12 }}>مالوش فرع متحدد — حدده من «الموظفين والصلاحيات» ← مكان الشغل</div>}
            {pm === "places" && <div className="row" style={{ gap: "4px 12px" }}>{locs.map((l) => <label key={l.id} className="row" style={{ gap: 4, alignItems: "center" }}><input type="checkbox" name="places" value={l.id} defaultChecked={s.places.includes(l.id) || (!s.places.length && l.id === s.home_loc)} />{l.name}</label>)}</div>}
            {pm === "any" && <div className="muted" style={{ fontSize: 12 }}>الحضور من أي فرع لنا أو مكان من الأماكن المضافة ليه تحت (البيت مثلاً)، وبيتسجّل انصرافه لوحده لو ساب المكان أكتر من البريك.{!s.extra.length && <b style={{ color: "var(--bad)" }}> مالوش مكان مضاف — ضيفه تحت.</b>}</div>}
            {pm === "free" && <div className="muted" style={{ fontSize: 12 }}>يحضر وينصرف من أي مكان (سواق مثلاً). مفيش انصراف بسبب المكان، بس لو الموبايل فصل ٣٠ دقيقة يتسجّل انصرافه.<b> محتاج موافقة شادي من تطبيقه — لحد ما يوافق بيفضل «فرع أو مكان متسجّل».</b></div>}
            {s.free_pending && <div style={{ fontSize: 12, fontWeight: 700, color: "#a16207" }}>⏳ طلب «من أي مكان» مستني موافقة شادي</div>}
            {pm === "pilot" && <div className="muted" style={{ fontSize: 12 }}>الحضور لازم من فرعه{s.home_loc ? ` (${ln(s.home_loc)})` : " (أو أي فرع لنا لو مالوش فرع)"}، والانصراف من أي مكان. لو الموبايل فصل ٣٠ دقيقة يتسجّل انصرافه.</div>}
          </div>
        </fieldset>
      </form>
      <div style={box}>
        <b>🏠 أماكن تانية مسموح يحضر منها (البيت، بيت العيلة…) — أي يوم</b>
        {s.extra.length > 0 ? (
          <div className="row" style={{ gap: 6 }}>{s.extra.map((x) => (
            <form key={x.id} action={removePlace} className="chip-r" style={{ cursor: "default" }}>
              <input type="hidden" name="id" value={x.id} /><input type="hidden" name="user" value={s.id} />
              <span>{x.name}</span><span className="muted num" style={{ fontSize: 11 }} dir="ltr">{x.lat.toFixed(4)}, {x.lng.toFixed(4)} · {x.radius}م</span>
              {edit && <button title="شيل المكان" style={{ border: 0, background: "none", cursor: "pointer", color: "var(--bad)", fontWeight: 800 }}>✕</button>}
            </form>
          ))}</div>
        ) : <div className="muted" style={{ fontSize: 12 }}>مفيش</div>}
        {edit && (
          <form action={addPlace} className="row" style={{ gap: 6, alignItems: "center" }}>
            <input type="hidden" name="user" value={s.id} /><input type="hidden" name="name" value={s.name} />
            <input name="pname" placeholder="اسم المكان (البيت)" style={{ width: 150 }} required />
            <input name="geo" placeholder="31.2346, 29.9590" dir="ltr" style={{ width: 170 }} required title="من جوجل مابس: كليك يمين على المكان وانسخ الأرقام" />
            <input name="radius" type="number" min="30" max="2000" defaultValue={150} style={{ width: 70 }} dir="ltr" /><span className="muted">متر</span>
            <button className="btn">＋ ضيف</button>
          </form>
        )}
      </div>
    </div>
  );
}
