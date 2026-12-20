import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import Tabs, { Flash } from "../Tabs";
import { saveTemplate, assignTemplate, confirmMonth, decideChange } from "./actions";

type Tpl = { id: number; name: string; kind: "fixed" | "flex"; start: string | null; end: string | null; flex: number | null; active: boolean; n: number };
type St = { id: string; name: string; job: string | null; template_id: number | null };
type Rq = { id: number; user_id: string; name: string; template: string; from: string; to: string | null; reason: string | null; status: string; note: string | null };
const ST: Record<string, string> = { pending: "⏳ مستني", approved: "✅ اتوافق", rejected: "❌ اترفض", cancelled: "ملغي" };
const MN = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export default async function ShiftTemplates({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; edit?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  if (!(can(me, "hr.shifts") || canSee(me, "hr.view"))) redirect("/hr");
  const edit = can(me, "hr.shifts");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("shift_templates_list");
  if (error) return <div className="badmsg">{error.message}</div>;
  const d = data as { templates: Tpl[]; staff: St[]; requests: Rq[]; month: string; confirmed: { by: string; at: string } | null };
  const label = (t: Tpl) => (t.kind === "flex" ? `مرنة ${t.flex} ساعة` : `${t.start}${t.end ? ` ← ${t.end}` : ""}`);
  const ed = d.templates.find((t) => String(t.id) === sp.edit);
  const act = d.templates.filter((t) => t.active);
  const pend = d.requests.filter((r) => r.status === "pending");
  return (
    <>
      <div className="top"><h1>الورديات الثابتة</h1></div>
      <Tabs cur="/hr/shifts" />
      <Flash sp={sp} />
      <div className="muted" style={{ fontSize: 13, marginTop: -6, marginBottom: 10 }}>اعمل الوردية مرة واحدة باسمها، وحط عليها الموظفين. تعيين الوردية بيظبط ميعاد البداية في «بيانات الصرف» و«ثابتة/مرنة» في «قواعد الحضور» لوحده. الميعاد اللي بيتحدد من بليل ليوم معيّن بيغلب عليها في اليوم ده بس.</div>

      <div className="card row" style={{ alignItems: "center", justifyContent: "space-between", borderColor: d.confirmed ? undefined : "#F5C800", borderWidth: d.confirmed ? undefined : 2 }}>
        <div><b>ورديات شهر {MN[Number(d.month.slice(5, 7)) - 1]}</b> — {d.confirmed ? <span>✅ اتأكدت ({d.confirmed.by}، {d.confirmed.at.slice(0, 10)})</span> : <span>لسه ما اتأكدتش — شغّالة زي الشهر اللي فات</span>}</div>
        {edit && <form action={confirmMonth}><button className="btn pri">{d.confirmed ? "أكّد تاني" : "راجعت — تأكيد"}</button></form>}
      </div>

      {pend.length > 0 && (
        <div className="card">
          <h2>طلبات تغيير وردية ({pend.length})</h2>
          <table><tbody>{pend.map((r) => (
            <tr key={r.id}><td><b>{r.name}</b></td><td>← {r.template}</td><td className="num">من {r.from}{r.to ? ` لـ ${r.to}` : " وعلى طول"}</td><td style={{ whiteSpace: "normal" }}>{r.reason}</td>
              <td><form action={decideChange} className="row" style={{ gap: 4, flexWrap: "nowrap" }}><input type="hidden" name="id" value={r.id} /><input name="note" placeholder="رد" style={{ width: 100 }} />
                <button name="ok" value="1" className="btn pri">وافق</button><button name="ok" value="0" className="btn">ارفض</button></form></td></tr>
          ))}</tbody></table>
        </div>
      )}

      <div className="card">
        <h2>الورديات</h2>
        <table><thead><tr><th>الاسم</th><th>المواعيد</th><th>عليها</th><th></th></tr></thead>
          <tbody>{d.templates.map((t) => (
            <tr key={t.id} style={{ opacity: t.active ? 1 : 0.5 }}><td><b>{t.name}</b>{!t.active && " (موقوفة)"}</td><td className="num">{label(t)}</td><td className="num">{t.n} موظف</td>
              <td>{edit && <a className="btn" href={`?edit=${t.id}`}>عدّل</a>}</td></tr>
          ))}{!d.templates.length && <tr><td colSpan={4} className="muted">لسه مفيش ورديات — ابدأ بأول واحدة تحت</td></tr>}</tbody></table>
        {edit && (
          <form action={saveTemplate} className="row" style={{ alignItems: "end", marginTop: 12 }} key={ed?.id ?? "new"}>
            {ed && <input type="hidden" name="id" value={ed.id} />}
            <label className="fld">اسم الوردية<input name="name" defaultValue={ed?.name} placeholder="صباحي / مسائي / مصنع مرن" required /></label>
            <label className="fld">النوع<select name="kind" defaultValue={ed?.kind ?? "fixed"}><option value="fixed">ثابتة (ميعاد)</option><option value="flex">مرنة (عدد ساعات)</option></select></label>
            <label className="fld">تبدأ (للثابتة)<input type="time" name="start" defaultValue={ed?.start ?? ""} /></label>
            <label className="fld">تخلص (للثابتة)<input type="time" name="end" defaultValue={ed?.end ?? ""} /></label>
            <label className="fld">ساعات (للمرنة)<input type="number" name="flex" step="0.5" min="1" max="16" defaultValue={ed?.flex ?? 8} dir="ltr" style={{ width: 80 }} /></label>
            {ed && <label className="fld">الحالة<select name="active" defaultValue={ed.active ? "1" : "0"}><option value="1">شغّالة</option><option value="0">موقوفة</option></select></label>}
            <button className="btn pri">{ed ? "احفظ التعديل" : "＋ ضيف وردية"}</button>
            {ed && <a className="btn" href="?">إلغاء</a>}
          </form>
        )}
      </div>

      {d.staff.length > 0 && (
        <div className="card">
          <h2>مين على أنهي وردية</h2>
          <table><tbody>{d.staff.map((s) => (
            <tr key={s.id}><td><b>{s.name}</b><div className="muted" style={{ fontSize: 12 }}>{s.job}</div></td>
              <td>{edit ? (
                <form action={assignTemplate} className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                  <input type="hidden" name="user" value={s.id} /><input type="hidden" name="name" value={s.name} />
                  <select name="template" defaultValue={s.template_id ?? ""}><option value="">— مالوش وردية —</option>{act.map((t) => <option key={t.id} value={t.id}>{t.name} ({label(t)})</option>)}</select>
                  <button className="btn">احفظ</button>
                </form>
              ) : (d.templates.find((t) => t.id === s.template_id)?.name ?? "—")}</td></tr>
          ))}</tbody></table>
        </div>
      )}

      {d.requests.some((r) => r.status !== "pending") && (
        <div className="card">
          <h2>آخر طلبات تغيير الوردية</h2>
          <table><tbody>{d.requests.filter((r) => r.status !== "pending").map((r) => (
            <tr key={r.id}><td>{r.name}</td><td>← {r.template}</td><td className="num">من {r.from}{r.to ? ` لـ ${r.to}` : " وعلى طول"}</td><td>{ST[r.status]}{r.note ? ` — ${r.note}` : ""}</td></tr>
          ))}</tbody></table>
        </div>
      )}
    </>
  );
}
