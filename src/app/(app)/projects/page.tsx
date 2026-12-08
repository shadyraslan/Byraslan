import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import { saveProject, doneTask } from "./actions";
import { P_ST, D_ST, ROLE, dm, ago } from "./ui";

type Row = { id: number; name: string; goal: string; dept: string; status: string; starts: string | null; due: string | null; my_role: string | null; managers: string | null;
  members: number; d_total: number; d_done: number; d_waiting: number; d_late: number; t_open: number; t_late: number; last_at: string | null; progress: number;
  phase: string | null; phases: number; next_ms: string | null; next_ms_due: string | null; ms_late: number };
type Work = {
  deliverables: { id: number; project_id: number; project: string; title: string; due: string | null; status: string; late: boolean | null; last_reply: string | null }[];
  tasks: { id: number; project_id: number; project: string; title: string; due: string | null; late: boolean | null; deliverable: string | null }[];
  events: { id: number; project_id: number; project: string; title: string; starts: string; place: string }[];
};

/** المشاريع: شغلي (المطلوب مني) + المشاريع اللي أنا فيها (أو كلها لمين معاه projects.all) + فتح مشروع جديد (أي موظف) */
export default async function Projects({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; f?: string; st?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const all = me.isOwner || canSee(me, "projects.all");
  const f = all && sp.f === "all" ? "all" : "mine";
  const sb = await supabaseServer();
  const [{ data: list }, { data: work }] = await Promise.all([sb.rpc("projects_list", { p_all: f === "all" }), sb.rpc("my_work")]);
  const st = sp.st ?? "active";
  const rows = ((list ?? []) as Row[]).filter((r) => st === "any" || r.status === st);
  const w = (work ?? { deliverables: [], tasks: [], events: [] }) as Work;
  const myLate = w.deliverables.filter((d) => d.late).length + w.tasks.filter((t) => t.late).length;
  const toReview = ((list ?? []) as Row[]).filter((r) => r.my_role === "manager").reduce((s, r) => s + r.d_waiting, 0);
  const q = (o: Record<string, string>) => `/projects?${new URLSearchParams({ f, st, ...o })}`;
  return (
    <>
      <div className="top"><h1>المشاريع</h1>
        <span className="row" style={{ gap: 6 }}>
          <Link className="btn" href="/projects/calendar">📅 التقويم</Link>
          <Link className="btn" href="/projects/people">👥 متابعة الناس</Link>
        </span>
      </div>
      {sp.err && <div className="badmsg">{sp.err}</div>}
      {sp.ok && <div className="okmsg">{sp.ok}</div>}

      <div className="kpis">
        <div className="kpi"><span>مطلوب مني أسلّمه</span><b className="num">{w.deliverables.length}</b></div>
        <div className="kpi"><span>مهامي المفتوحة</span><b className="num">{w.tasks.length}</b></div>
        <div className={`kpi${myLate ? " hl" : ""}`}><span>متأخر عليّا</span><b className="num">{myLate}</b></div>
        <div className={`kpi${toReview ? " hl" : ""}`}><span>تسليمات مستنية مراجعتي</span><b className="num">{toReview}</b></div>
      </div>

      {(w.deliverables.length > 0 || w.tasks.length > 0 || w.events.length > 0) && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>شغلي</h2>
          <table>
            <tbody>
              {w.deliverables.map((d) => (
                <tr key={`d${d.id}`}>
                  <td>🎯 <b>{d.title}</b><div className="muted" style={{ fontSize: 12 }}>{d.project}{d.last_reply ? ` — ملاحظة المدير: ${d.last_reply}` : ""}</div></td>
                  <td style={{ color: D_ST[d.status][1], fontWeight: 700 }}>{D_ST[d.status][0]}</td>
                  <td style={{ color: d.late ? "var(--bad)" : undefined }}>{dm(d.due)}{d.late ? " (متأخر)" : ""}</td>
                  <td><Link className="btn pri" href={`/projects/${d.project_id}?tab=work#d${d.id}`}>{d.status === "submitted" ? "افتح" : "سلّم"}</Link></td>
                </tr>
              ))}
              {w.tasks.map((t) => (
                <tr key={`t${t.id}`}>
                  <td>📝 {t.title}<div className="muted" style={{ fontSize: 12 }}>{t.project}{t.deliverable ? ` — ${t.deliverable}` : ""}</div></td>
                  <td className="muted">مهمة</td>
                  <td style={{ color: t.late ? "var(--bad)" : undefined }}>{dm(t.due)}{t.late ? " (متأخرة)" : ""}</td>
                  <td>
                    <form action={doneTask}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="done" value="1" /><input type="hidden" name="back" value="/projects" />
                      <button className="btn">✓ خلصت</button></form>
                  </td>
                </tr>
              ))}
              {w.events.map((e) => (
                <tr key={`e${e.id}`}>
                  <td>📅 {e.title}<div className="muted" style={{ fontSize: 12 }}>{e.project}{e.place ? ` — ${e.place}` : ""}</div></td>
                  <td className="muted">ميعاد</td>
                  <td>{new Date(e.starts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                  <td><Link className="btn" href={`/projects/${e.project_id}?tab=cal`}>افتح</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ overflowX: "auto" }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span className="row" style={{ gap: 6 }}>
            <Link className={f === "mine" ? "btn pri" : "btn"} href={q({ f: "mine" })}>مشاريعي</Link>
            {all && <Link className={f === "all" ? "btn pri" : "btn"} href={q({ f: "all" })}>كل المشاريع</Link>}
          </span>
          <span className="row" style={{ gap: 6 }}>
            {[["active", "الشغالة"], ["paused", "المتوقفة"], ["done", "اللي خلصت"], ["any", "الكل"]].map(([k, l]) => (
              <Link key={k} className={st === k ? "btn pri" : "btn"} href={q({ st: k })}>{l}</Link>
            ))}
          </span>
        </div>
        <table>
          <thead><tr><th>المشروع</th><th>المدير</th><th>الإنجاز</th><th>مستني مراجعة</th><th>متأخر</th><th>الميعاد</th><th>آخر حركة</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/projects/${r.id}`}><b>{r.name}</b></Link>
                  <div className="muted" style={{ fontSize: 12 }}>{r.dept && `${r.dept} — `}{r.members} في الفريق{r.my_role ? ` — أنت ${ROLE[r.my_role]}` : ""}
                    {r.status !== "active" && <span style={{ color: P_ST[r.status][1] }}> — {P_ST[r.status][0]}</span>}</div></td>
                <td>{r.managers ?? "—"}</td>
                <td style={{ minWidth: 120 }}>
                  <div style={{ background: "var(--sunk)", borderRadius: 99, height: 8, overflow: "hidden" }}><div style={{ width: `${r.progress}%`, height: 8, background: "var(--good)" }} /></div>
                  <span className="muted" style={{ fontSize: 12 }}>{r.d_done} من {r.d_total} مخرج ({r.progress}%)</span>
                  {r.phase && <div style={{ fontSize: 12 }}>📍 {r.phase}{r.phases > 1 ? ` (من ${r.phases} مراحل)` : ""}</div>}
                  {r.next_ms && <div style={{ fontSize: 12, color: r.ms_late ? "var(--bad)" : "#B7791F" }}>◆ {r.next_ms} — {dm(r.next_ms_due)}</div>}
                </td>
                <td className="num" style={{ color: r.d_waiting ? "#B7791F" : undefined, fontWeight: r.d_waiting ? 700 : undefined }}>{r.d_waiting || "—"}</td>
                <td className="num" style={{ color: r.d_late + r.t_late ? "var(--bad)" : undefined, fontWeight: 700 }}>{r.d_late + r.t_late || "—"}</td>
                <td>{dm(r.due)}</td>
                <td className="muted">{ago(r.last_at)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="muted">مفيش مشاريع هنا لسه — افتح مشروع من تحت.</td></tr>}
          </tbody>
        </table>
      </div>

      <details className="card" open={!rows.length}>
        <summary><b>➕ افتح مشروع جديد</b> — هتبقى أنت مديره، وتضيف الفريق والمخرجات بعدها</summary>
        <form action={saveProject} style={{ display: "grid", gap: 8, marginTop: 10, maxWidth: 640 }}>
          <label className="fld">اسم المشروع<input name="name" required placeholder="مثلاً: إطلاق فرع المعادي" /></label>
          <label className="fld">الهدف (إيه اللي لازم يحصل في الآخر)<textarea name="goal" rows={2} /></label>
          <div className="row">
            <label className="fld" style={{ flex: 1 }}>القسم<input name="dept" placeholder="تسويق، برمجة، موارد بشرية…" /></label>
            <label className="fld">يبدأ<input type="date" name="starts" /></label>
            <label className="fld">آخر ميعاد<input type="date" name="due" /></label>
          </div>
          <button className="btn pri" style={{ justifySelf: "start" }}>افتح المشروع</button>
        </form>
      </details>
    </>
  );
}
