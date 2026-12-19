import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import { Flash } from "../Tabs";
import Row, { type Staff } from "./Row";
import { saveLoc, saveAuto } from "./actions";

type Loc = { id: string; name: string; type: string; lat: number | null; lng: number | null; radius: number };

export default async function AttendanceRules({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; q?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  if (!(can(me, "hr.shifts") || canSee(me, "hr.view"))) redirect("/dashboard");
  const edit = can(me, "hr.shifts");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("att_rules_list");
  if (error) return <div className="badmsg">{error.message}</div>;
  const d = data as { staff: Staff[]; locs: Loc[]; day_hours: number; auto: { on: boolean; break_min: number } };
  const q = (sp.q ?? "").trim();
  const staff = q ? d.staff.filter((s) => s.name.includes(q) || (s.job ?? "").includes(q)) : d.staff;
  const noGeo = d.locs.filter((l) => l.lat == null);
  return (
    <>
      <div className="top"><h1>قواعد الحضور</h1></div>
      <Flash sp={sp} />
      <p className="muted" style={{ marginTop: -6 }}>لكل موظف: مواعيده ثابتة ولا مرنة، ويحضر منين — فرعه، أو فروع معيّنة، أو من أي مكان، وممكن من البيت.</p>

      <details className="card" open={noGeo.length > 0} style={{ marginBottom: 14 }}>
        <summary style={{ cursor: "pointer" }}><b>📍 أماكن الفروع على الخريطة</b> {noGeo.length > 0 ? <span style={{ color: "var(--bad)" }}>— {noGeo.length} من غير مكان، والتحقق من المكان مش شغّال فيهم</span> : <span className="muted">— كلها متحددة</span>}</summary>
        <div className="muted" style={{ fontSize: 12.5, margin: "8px 0" }}>من جوجل مابس: كليك يمين على الفرع ← اضغط على الأرقام اللي فوق عشان تتنسخ ← الصقها هنا. النطاق = المسافة المسموحة حوالين الفرع بالمتر.</div>
        <table><tbody>
          {d.locs.map((l) => (
            <tr key={l.id}><td><b>{l.name}</b></td><td>
              <form action={saveLoc} className="row" style={{ gap: 6, alignItems: "center" }}>
                <input type="hidden" name="id" value={l.id} /><input type="hidden" name="name" value={l.name} />
                <input name="geo" defaultValue={l.lat != null ? `${l.lat}, ${l.lng}` : ""} placeholder="31.2346, 29.9590" dir="ltr" style={{ width: 190 }} disabled={!edit} />
                <input name="radius" type="number" defaultValue={l.radius ?? 150} dir="ltr" style={{ width: 70 }} disabled={!edit} /><span className="muted">متر</span>
                {edit && <button className="btn">احفظ</button>}
              </form>
            </td></tr>
          ))}
        </tbody></table>
      </details>

      <form action={saveAuto} className="card row" style={{ alignItems: "center", gap: 8, marginBottom: 14 }}>
        <b>🚶 الانصراف الأوتوماتيك</b>
        <select name="on" defaultValue={d.auto.on ? "1" : "0"} disabled={!edit}><option value="1">شغّال</option><option value="0">مقفول</option></select>
        <span>البريك في اليوم</span><input name="break_min" type="number" min="0" max="240" defaultValue={d.auto.break_min} style={{ width: 70 }} dir="ltr" disabled={!edit} /><span>دقيقة (ممكن تتقسم)</span>
        {edit && <button className="btn">احفظ</button>}
        <div className="muted" style={{ fontSize: 12.5, flexBasis: "100%" }}>التطبيق بيراقب المكان اللي الموظف سجّل منه. لو مجموع وقته برّه المكان عدّى البريك وهو لسه برّه، بيتسجّله انصراف بالساعة اللي خرج فيها. محتاج الموظف يدّي التطبيق إذن الموقع «طول الوقت». مش بيتطبّق على «أي مكان».</div>
      </form>

      <form className="row" style={{ marginBottom: 10 }}><input name="q" defaultValue={q} placeholder="🔍 دوّر باسم الموظف أو وظيفته" style={{ flex: 1, maxWidth: 360 }} /><button className="btn">دوّر</button></form>
      {staff.map((s) => <Row key={s.id} s={s} locs={d.locs.map((l) => ({ id: l.id, name: l.name }))} dayHours={d.day_hours} edit={edit} />)}
      {!staff.length && <div className="muted">مفيش موظفين بالاسم ده</div>}
      <div className="note" style={{ marginTop: 12 }}>الميعاد الثابت ويوم الراحة من «المرتبات ← إعداد المرتبات»، وجدول كل يوم من «الورديات والأذون». اللي يسجّل برّه المكان المسموح أو من موبايل جديد بيروح للمدير يوافق.</div>
    </>
  );
}
