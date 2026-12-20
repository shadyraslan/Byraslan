import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Tabs, { Flash } from "../../Tabs";
import { savePay } from "../../pay-actions";

const DAYS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
type P = { user_id: string; pay_type: string; base: number; allowances: number; insurance_wage: number; shift_start: string; rest_day: number; rest_per_month: number; hire_date: string; custody_max: number | null; manager_id: string | null; presence_checks: number | null; per_order: number; rider_id: number | null };

export default async function PaySetup({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "hr.pay")) redirect("/hr/payroll");
  const sb = await supabaseServer();
  const [{ data: people }, { data: pays }, { data: riders }, { data: atts }, { data: tpls }] = await Promise.all([
    sb.from("profiles").select("id,name,job,is_test").eq("active", true).order("name"),
    sb.from("employee_pay").select("*"),
    sb.from("riders").select("id,name,phone").eq("active", true).order("name"),
    sb.from("employee_attendance").select("user_id,hours_mode,flex_hours,template_id"),
    sb.from("shift_templates").select("id,name"),
  ]);
  const AM = new Map(((atts ?? []) as { user_id: string; hours_mode: string; flex_hours: number | null; template_id: number | null }[]).map((a) => [a.user_id, a]));
  const TM = new Map(((tpls ?? []) as { id: number; name: string }[]).map((t) => [t.id, t.name]));
  const PM = new Map(((pays ?? []) as P[]).map((p) => [p.user_id, p]));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <div className="top"><h1>بيانات الصرف</h1></div>
      <Tabs cur="/hr/payroll" />
      <Flash sp={sp} />
      <div className="card muted">المرتب يُحسب من هذه البيانات + الحضور + اللائحة. اليومية: اكتب أجر اليوم مكان المرتب. بالساعة (الطيارين): اكتب سعر الساعة — بيتحسب على الساعات اللي اشتغلها فعلاً، ومفيش خصم غياب ولا تأخير، وممكن «خدمة توصيل» على كل طلب سلّمه (اختار اسمه كمندوب). موعد بداية الوردية الثابت يُحسب منه التأخير إذا لم يحدد المدير وردية لليوم؛ اللي ساعاته مرنة بيظهر «مرنة» هنا وبيتعدل من «قواعد الحضور» أو «الورديات الثابتة». الراحة «مرنة»: المدير المباشر (أو الموارد البشرية) يحدد أيامها كل شهر من «أيام الراحة المرنة»، والزيادة عن العدد بتتخصم من السنوي. المدير المباشر هو من يعمل الورديات والأذون والتقييم لموظفيه.</div>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الموظف</th><th>النظام</th><th>المرتب / اليومية / سعر الساعة</th><th>خدمة توصيل للطلب</th><th>اسمه كمندوب</th><th>البدلات</th><th>أجر التأمينات</th><th>بداية الوردية</th><th>الراحة</th><th>التعيين</th><th>أقصى عهدة</th><th>تأكيدات تواجد/يوم</th><th>المدير المباشر</th><th></th></tr></thead>
          <tbody>{(people ?? []).filter((p) => !p.is_test).map((p) => {
            const x = PM.get(p.id);
            const fid = `f-${p.id}`;
            return (
              <tr key={p.id}>
                <td><b>{p.name}</b><div className="muted" style={{ fontSize: 12 }}>{p.job}</div><form id={fid} action={savePay}><input type="hidden" name="user" value={p.id} /></form></td>
                <td><select form={fid} name="pay_type" defaultValue={x?.pay_type ?? "monthly"}><option value="monthly">شهري</option><option value="daily">يومية</option><option value="hourly">بالساعة</option></select></td>
                <td><input form={fid} name="base" defaultValue={x?.base ?? ""} inputMode="decimal" dir="ltr" style={{ width: 90 }} /></td>
                <td><input form={fid} name="per_order" defaultValue={x?.per_order || ""} placeholder="—" inputMode="decimal" dir="ltr" style={{ width: 70 }} /></td>
                <td><select form={fid} name="rider" defaultValue={x?.rider_id ?? ""}><option value="">—</option>{(riders ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></td>
                <td><input form={fid} name="allowances" defaultValue={x?.allowances ?? 0} inputMode="decimal" dir="ltr" style={{ width: 80 }} /></td>
                <td><input form={fid} name="ins" defaultValue={x?.insurance_wage ?? 0} inputMode="decimal" dir="ltr" style={{ width: 80 }} /></td>
                <td>{AM.get(p.id)?.hours_mode === "flex"
                  ? <><input form={fid} name="shift" type="hidden" value={(x?.shift_start ?? "09:00").slice(0, 5)} /><b>مرنة {AM.get(p.id)?.flex_hours ?? 8} ساعة</b></>
                  : <input form={fid} name="shift" type="time" defaultValue={(x?.shift_start ?? "09:00").slice(0, 5)} />}
                  <div className="muted" style={{ fontSize: 11.5 }}>{AM.get(p.id)?.template_id ? `وردية «${TM.get(AM.get(p.id)!.template_id!) ?? ""}»` : ""} <a href="/hr/attendance-rules">تعديل</a></div></td>
                <td><select form={fid} name="rest" defaultValue={x?.rest_day ?? 5}>{DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}<option value={-1}>مرنة</option></select>
                  <div className="row" style={{ gap: 4, fontSize: 11.5, marginTop: 4 }}><input form={fid} name="rpm" defaultValue={x?.rest_per_month ?? 4} inputMode="numeric" dir="ltr" style={{ width: 40, height: 26 }} /> يوم/شهر لو مرنة</div></td>
                <td><input form={fid} name="hire" type="date" defaultValue={x?.hire_date ?? today} /></td>
                <td><input form={fid} name="cmax" defaultValue={x?.custody_max ?? ""} placeholder="مفتوح" inputMode="decimal" dir="ltr" style={{ width: 80 }} /></td>
                <td><input form={fid} name="pchk" defaultValue={x?.presence_checks ?? ""} placeholder="الافتراضي" inputMode="numeric" dir="ltr" style={{ width: 80 }} /></td>
                <td><select form={fid} name="mgr" defaultValue={x?.manager_id ?? ""}><option value="">—</option>{(people ?? []).filter((q) => q.id !== p.id && !q.is_test).map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select></td>
                <td><button form={fid} className="btn pri" style={{ height: 34 }}>حفظ</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}
