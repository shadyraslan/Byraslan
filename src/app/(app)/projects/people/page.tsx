import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";
import { ago } from "../ui";

type R = { user_id: string; name: string; job: string | null; projects: number; open_items: number; late_items: number; waiting: number;
  accepted_30: number; returned_30: number; tasks_done_7: number; actions_7: number; last_at: string | null; idle_days: number | null };

/** متابعة الناس: كل واحد في المشاريع — عليه كام، متأخر كام، اتقبله كام ورجعله كام، وآخر حركة عملها من كام يوم.
 *  المالك واللي معاه projects.all بيشوفوا الكل؛ مدير المشروع بيشوف فريق مشاريعه. */
export default async function ProjectsPeople() {
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  const { data } = await sb.rpc("projects_people", { p_project: null });
  const rows = (data ?? []) as R[];
  const idle = rows.filter((r) => r.idle_days == null || r.idle_days >= 3);
  return (
    <>
      <div className="top"><h1>متابعة الناس في المشاريع</h1><Link className="btn" href="/projects">← المشاريع</Link></div>
      <div className="kpis">
        <div className="kpi"><span>في المشاريع</span><b className="num">{rows.length}</b></div>
        <div className={`kpi${rows.some((r) => r.late_items) ? " hl" : ""}`}><span>لديهم أشياء متأخرة</span><b className="num">{rows.filter((r) => r.late_items).length}</b></div>
        <div className={`kpi${idle.length ? " hl" : ""}`}><span>لم يعملوا شيئاً منذ ٣ أيام أو أكثر</span><b className="num">{idle.length}</b></div>
      </div>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الاسم</th><th>مشاريع</th><th>عليه</th><th>متأخر</th><th>سلّم ومستني</th><th>مقبول (٣٠ يوماً)</th><th>رجعله (٣٠ يوم)</th><th>مهام خلصها (٧ أيام)</th><th>حركات (٧ أيام)</th><th>آخر حركة</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const bad = r.idle_days == null || r.idle_days >= 3;
              return (
                <tr key={r.user_id}>
                  <td><b>{r.name}</b><div className="muted" style={{ fontSize: 12 }}>{r.job ?? ""}</div></td>
                  <td className="num">{r.projects}</td>
                  <td className="num">{r.open_items}</td>
                  <td className="num" style={{ color: r.late_items ? "var(--bad)" : undefined, fontWeight: 700 }}>{r.late_items || "—"}</td>
                  <td className="num">{r.waiting || "—"}</td>
                  <td className="num" style={{ color: "var(--good)" }}>{r.accepted_30 || "—"}</td>
                  <td className="num" style={{ color: r.returned_30 ? "var(--bad)" : undefined }}>{r.returned_30 || "—"}</td>
                  <td className="num">{r.tasks_done_7 || "—"}</td>
                  <td className="num">{r.actions_7 || "—"}</td>
                  <td style={{ color: bad ? "var(--bad)" : undefined, fontWeight: bad ? 700 : undefined }}>{r.last_at ? ago(r.last_at) : "ولا حركة"}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={10} className="muted">لا يوجد أحد في مشاريع بعد.</td></tr>}
          </tbody>
        </table>
        <div className="note">«آخر حركة» = آخر شيء عمله في أي مشروع (سلّم، أنهى مهمة، كتب في النقاش، بدأ في مخرج…). من بالأحمر لم يعمل أي شيء منذ ٣ أيام أو أكثر.
          ومدير كل مشروع يصله ملخص يومياً الساعة ٩ مساءً فيه نفس الأسماء.</div>
      </div>
    </>
  );
}
