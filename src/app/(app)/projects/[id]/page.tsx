import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";
import Choice from "@/components/Choice";
import { Upload, FileLink } from "../Files";
import { P_ST, D_ST, ROLE, dm, late, ago, hm } from "../ui";
import {
  saveProject, setMember, saveDeliverable, removeDeliverable, startDeliverable, submitDeliverable, decideSubmission,
  saveTask, doneTask, removeTask, postMessage, saveEvent, savePhase, saveMilestone, reachMilestone,
} from "../actions";

type Prj = { id: number; name: string; goal: string; dept: string; status: string; starts: string | null; due: string | null; created_at: string };
type Mem = { user_id: string; role: string; added_at: string };
type Ph = { id: number; name: string; starts: string | null; due: string | null; sort: number };
type Ms = { id: number; phase_id: number | null; title: string; due: string | null; reached_at: string | null; reached_by: string | null; note: string };
type Del = { id: number; phase_id: number | null; title: string; details: string; assignee: string | null; due: string | null; status: string; sort: number };
type Tsk = { id: number; deliverable_id: number | null; title: string; assignee: string | null; due: string | null; done_at: string | null; done_by: string | null };
type Sub = { id: number; deliverable_id: number; by: string; note: string; files: string[]; link: string; at: string; decision: string | null; reply: string; decided_by: string | null; decided_at: string | null };
type Msg = { id: number; by: string; body: string; files: string[]; mentions: string[]; at: string; deliverable_id: number | null };
type Evt = { id: number; title: string; starts: string; ends: string | null; place: string };
type Log = { id: number; by: string | null; text: string; at: string };

const TABS: [string, string][] = [["work", "المخرجات والمهام"], ["chat", "النقاش"], ["files", "الملفات"], ["team", "الفريق"], ["cal", "المواعيد"], ["log", "السجل"], ["info", "بيانات المشروع"]];

/** صفحة المشروع: المخرجات (تسليم ومراجعة) والمهام، النقاش، الملفات، الفريق، المواعيد، والسجل */
export default async function Project({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; tab?: string }> }) {
  const { id: sid } = await params;
  const sp = await searchParams;
  const id = Number(sid);
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  const [{ data: p }, { data: role }] = await Promise.all([
    sb.from("projects").select("id,name,goal,dept,status,starts,due,created_at").eq("id", id).maybeSingle(),
    sb.rpc("proj_role", { p: id }),
  ]);
  if (!p || !role) redirect("/projects?err=" + encodeURIComponent("المشروع ده مش موجود أو مش معاك"));
  const prj = p as Prj;
  const mgr = role === "manager";
  const member = role === "manager" || role === "member";
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "work";

  const [{ data: mems }, { data: dels }, { data: tsks }, { data: staff }] = await Promise.all([
    sb.from("project_members").select("user_id,role,added_at").eq("project_id", id).is("removed_at", null),
    sb.from("project_deliverables").select("id,phase_id,title,details,assignee,due,status,sort").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
    sb.from("project_tasks").select("id,deliverable_id,title,assignee,due,done_at,done_by").eq("project_id", id).is("removed_at", null).order("done_at", { nullsFirst: true }).order("due", { nullsFirst: false }).order("id"),
    sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).eq("is_test", false).order("name"),
  ]);
  const M = (mems ?? []) as Mem[];
  const D = (dels ?? []) as Del[];
  const T = (tsks ?? []) as Tsk[];
  const people = (staff ?? []) as { id: string; name: string; job: string | null }[];
  const nm = new Map(people.map((x) => [x.id, x.name]));
  const name = (u: string | null) => (u ? nm.get(u) ?? "—" : "—");
  const workers = M.filter((m) => m.role !== "viewer");
  const dIds = D.map((d) => d.id);
  const [{ data: phs }, { data: mss }] = await Promise.all([
    sb.from("project_phases").select("id,name,starts,due,sort").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
    sb.from("project_milestones").select("id,phase_id,title,due,reached_at,reached_by,note").eq("project_id", id).is("removed_at", null).order("due", { nullsFirst: false }).order("id"),
  ]);
  const PH = (phs ?? []) as Ph[];
  const MS = (mss ?? []) as Ms[];
  const groups: { ph: Ph | null; items: Del[] }[] = PH.length
    ? [...PH.map((ph) => ({ ph, items: D.filter((d) => d.phase_id === ph.id) })), { ph: null, items: D.filter((d) => !d.phase_id || !PH.some((x) => x.id === d.phase_id)) }].filter((g) => g.ph || g.items.length)
    : [{ ph: null, items: D }];
  const phaseSel = (def: number | null) => PH.length > 0 && (
    <select name="phase" defaultValue={def ?? ""}><option value="">— من غير مرحلة —</option>{PH.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
  );
  const [{ data: subs }, { data: msgs }, { data: evts }, { data: logs }] = await Promise.all([
    dIds.length ? sb.from("project_submissions").select("id,deliverable_id,by,note,files,link,at,decision,reply,decided_by,decided_at").in("deliverable_id", dIds).order("id") : Promise.resolve({ data: [] }),
    tab === "chat" || tab === "files" ? sb.from("project_messages").select("id,by,body,files,mentions,at,deliverable_id").eq("project_id", id).order("at", { ascending: false }).limit(300) : Promise.resolve({ data: [] }),
    sb.from("project_events").select("id,title,starts,ends,place").eq("project_id", id).is("removed_at", null).order("starts"),
    tab === "log" ? sb.from("project_log").select("id,by,text,at").eq("project_id", id).order("at", { ascending: false }).limit(300) : Promise.resolve({ data: [] }),
  ]);
  const S_ = (subs ?? []) as Sub[];
  const subsOf = (d: number) => S_.filter((s) => s.deliverable_id === d);
  const done = D.filter((d) => d.status === "accepted").length;
  const progress = D.length ? Math.round((100 * done) / D.length) : 0;
  const lateN = D.filter((d) => !["accepted", "submitted"].includes(d.status) && late(d.due)).length + T.filter((t) => !t.done_at && late(t.due)).length;
  const hid = (k: string, v: string | number) => <input type="hidden" name={k} value={v} />;
  const base = (t: string) => <>{hid("project", id)}{hid("tab", t)}</>;
  const assigneeSel = (def: string | null, req = false) => (
    <select name="assignee" defaultValue={def ?? ""} required={req}>
      <option value="">— مين المسؤول؟ —</option>
      {workers.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}
    </select>
  );

  const msRow = (m: Ms) => {
    const ml = !m.reached_at && late(m.due);
    return (
      <div key={m.id} className="row" style={{ gap: 6, alignItems: "center", padding: "3px 0" }}>
        <span style={{ color: m.reached_at ? "var(--good)" : ml ? "var(--bad)" : "#B7791F", fontSize: 16 }}>{m.reached_at ? "🏁" : "◆"}</span>
        <b style={{ flex: 1 }}>{m.title}</b>
        <span style={{ fontSize: 12, color: ml ? "var(--bad)" : "var(--muted)" }}>
          {m.reached_at ? `اتحقق ${hm(m.reached_at)} — ${name(m.reached_by)}${m.note ? ` (${m.note})` : ""}` : `${dm(m.due)}${ml ? " — متأخر" : ""}`}
        </span>
        {mgr && (m.reached_at ? (
          <form action={reachMilestone}>{base("work")}{hid("id", m.id)}{hid("reached", "0")}<button className="btn" style={{ height: 26 }}>رجّعه</button></form>
        ) : (
          <form action={reachMilestone} className="row" style={{ gap: 4 }}>{base("work")}{hid("id", m.id)}{hid("reached", "1")}
            <input name="note" placeholder="ملاحظة (اختياري)" style={{ width: 140, height: 26 }} /><button className="btn pri" style={{ height: 26 }}>🏁 اتحقق</button></form>
        ))}
        {mgr && <form action={saveMilestone}>{base("work")}{hid("id", m.id)}{hid("remove", "1")}{hid("title", m.title)}<button className="btn" style={{ height: 26 }} title="شيل المَعلَم">🗑</button></form>}
      </div>
    );
  };
  const taskRow = (t: Tsk, back: string) => (
    <div key={t.id} className="row" style={{ gap: 6, alignItems: "center", padding: "4px 0", borderBottom: "1px dashed var(--line)" }}>
      {(mgr || t.assignee === me.id) ? (
        <form action={doneTask}>{base(back)}{hid("id", t.id)}{hid("done", t.done_at ? "0" : "1")}
          <button className="btn" style={{ height: 26, minWidth: 34 }} title={t.done_at ? "رجّعها مفتوحة" : "خلصت"}>{t.done_at ? "✓" : "○"}</button></form>
      ) : <span style={{ width: 34, textAlign: "center" }}>{t.done_at ? "✓" : "○"}</span>}
      <span style={{ flex: 1, textDecoration: t.done_at ? "line-through" : undefined, color: t.done_at ? "var(--muted)" : undefined }}>{t.title}</span>
      <span className="muted" style={{ fontSize: 12 }}>{name(t.assignee)}</span>
      <span style={{ fontSize: 12, color: !t.done_at && late(t.due) ? "var(--bad)" : "var(--muted)" }}>{dm(t.due)}</span>
      {(mgr || t.assignee === me.id) && !t.done_at && (
        <form action={removeTask}>{base(back)}{hid("id", t.id)}<button className="btn" style={{ height: 26 }} title="شيل المهمة">🗑</button></form>
      )}
    </div>
  );
  const addTask = (deliverable: number | null) => member && (
    <details style={{ marginTop: 6 }}>
      <summary className="muted" style={{ cursor: "pointer" }}>➕ مهمة</summary>
      <form action={saveTask} className="row" style={{ gap: 6, marginTop: 6 }}>
        {base("work")}{deliverable && hid("deliverable", deliverable)}
        <input name="title" required placeholder="المهمة" style={{ flex: 1, minWidth: 180 }} />
        {mgr ? assigneeSel(me.id) : hid("assignee", me.id)}
        <input type="date" name="due" />
        <button className="btn pri">ضيف</button>
      </form>
    </details>
  );

  return (
    <>
      <div className="top">
        <h1>{prj.name}</h1>
        <span className="row" style={{ gap: 6, alignItems: "center" }}>
          <span className="pill" style={{ color: P_ST[prj.status][1] }}>{P_ST[prj.status][0]}</span>
          <span className="pill">أنت {ROLE[role as string] ?? "متابع"}</span>
          <Link className="btn" href="/projects">← المشاريع</Link>
        </span>
      </div>
      {sp.err && <div className="badmsg">{sp.err}</div>}
      {sp.ok && <div className="okmsg">{sp.ok}</div>}
      {prj.goal && <div className="note" style={{ marginBottom: 10 }}>🎯 {prj.goal}</div>}
      <div className="kpis">
        <div className="kpi"><span>الإنجاز</span><b className="num">{progress}%</b></div>
        <div className="kpi"><span>المخرجات</span><b className="num">{done}/{D.length}</b></div>
        <div className={`kpi${D.some((d) => d.status === "submitted") ? " hl" : ""}`}><span>مستني مراجعة</span><b className="num">{D.filter((d) => d.status === "submitted").length}</b></div>
        <div className={`kpi${lateN ? " hl" : ""}`}><span>متأخر</span><b className="num">{lateN}</b></div>
        <div className="kpi"><span>الميعاد</span><b className="num">{dm(prj.due)}</b></div>
      </div>
      <div className="row" style={{ gap: 6, margin: "4px 0 12px" }}>
        {TABS.filter(([k]) => k !== "info" || mgr).map(([k, l]) => <Link key={k} className={tab === k ? "btn pri" : "btn"} href={`/projects/${id}?tab=${k}`}>{l}</Link>)}
      </div>

      {tab === "work" && (
        <>
          {(PH.length > 0 || MS.length > 0 || mgr) && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>المراحل والمعالم</h2>
              {PH.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(PH.length, 4)}, minmax(0, 1fr))`, gap: 8, marginBottom: 8 }}>
                  {PH.map((ph, i) => {
                    const its = D.filter((d) => d.phase_id === ph.id);
                    const ok = its.filter((d) => d.status === "accepted").length;
                    const pc = its.length ? Math.round((100 * ok) / its.length) : 0;
                    const full = its.length > 0 && ok === its.length;
                    const pl = !full && late(ph.due);
                    return (
                      <div key={ph.id} style={{ border: `1.5px solid ${full ? "var(--good)" : pl ? "var(--bad)" : "var(--line)"}`, borderRadius: 12, padding: 8 }}>
                        <div className="muted" style={{ fontSize: 11.5 }}>المرحلة {i + 1}</div>
                        <b>{full ? "✓ " : ""}{ph.name}</b>
                        <div className="muted" style={{ fontSize: 12 }}>{dm(ph.starts)} ← {dm(ph.due)}{pl ? " — متأخرة" : ""}</div>
                        <div style={{ background: "var(--sunk)", borderRadius: 99, height: 6, overflow: "hidden", margin: "6px 0" }}><div style={{ width: `${pc}%`, height: 6, background: "var(--good)" }} /></div>
                        <div className="muted" style={{ fontSize: 12 }}>{ok} من {its.length} مخرج</div>
                        {MS.filter((m) => m.phase_id === ph.id).map(msRow)}
                        {mgr && (
                          <details style={{ marginTop: 4 }}>
                            <summary className="muted" style={{ cursor: "pointer", fontSize: 12 }}>✏️ عدّل</summary>
                            <form action={savePhase} style={{ display: "grid", gap: 4, marginTop: 4 }}>
                              {base("work")}{hid("id", ph.id)}
                              <input name="name" defaultValue={ph.name} required />
                              <div className="row" style={{ gap: 4 }}><input type="date" name="starts" defaultValue={ph.starts ?? ""} /><input type="date" name="due" defaultValue={ph.due ?? ""} /></div>
                              <label className="fld">الترتيب<input type="number" name="sort" defaultValue={ph.sort} style={{ width: 70 }} /></label>
                              <button className="btn pri">حفظ</button>
                            </form>
                            <form action={savePhase} style={{ marginTop: 4 }}>{base("work")}{hid("id", ph.id)}{hid("remove", "1")}{hid("name", ph.name)}<button className="btn">🗑 شيل المرحلة</button></form>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {MS.filter((m) => !m.phase_id).map(msRow)}
              {!PH.length && !MS.length && <div className="muted">المشروع ده من غير مراحل. لو كبير قسّمه مراحل (مثلاً: تجهيز ← تنفيذ ← افتتاح) وحط معالم بمواعيد (مثلاً: «استلام المحل»).</div>}
              {mgr && (
                <div className="row" style={{ gap: 12, marginTop: 10, alignItems: "start" }}>
                  <form action={savePhase} className="row" style={{ gap: 4 }}>
                    {base("work")}
                    <input name="name" required placeholder="مرحلة جديدة" style={{ width: 160 }} />
                    <label className="fld">من<input type="date" name="starts" /></label>
                    <label className="fld">لحد<input type="date" name="due" /></label>
                    <button className="btn pri">➕ مرحلة</button>
                  </form>
                  <form action={saveMilestone} className="row" style={{ gap: 4 }}>
                    {base("work")}
                    <input name="title" required placeholder="مَعلَم — مثلاً: استلام المحل" style={{ width: 180 }} />
                    <label className="fld">ميعاده<input type="date" name="due" required /></label>
                    {phaseSel(null)}
                    <button className="btn pri">◆ مَعلَم</button>
                  </form>
                </div>
              )}
              <div className="note">المرحلة بتخلص لما كل مخرجاتها تتقبل. المَعلَم نقطة مهمة بميعاد — المدير بيعلّمه «اتحقق» والفريق كله بيوصله إشعار.</div>
            </div>
          )}
          {!D.length && <div className="card muted">{mgr ? "ابدأ بالمخرجات: كل حاجة لازم تتسلّم في المشروع — ليها مسؤول وميعاد." : "مدير المشروع لسه ماحددش المخرجات."}</div>}
          {groups.map((g) => (<div key={g.ph?.id ?? 0}>
          {PH.length > 0 && <h2 style={{ margin: "14px 4px 6px" }}>{g.ph ? `📍 ${g.ph.name}` : "من غير مرحلة"} <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>{g.items.length} مخرج</span></h2>}
          {g.items.map((d) => {
            const ss = subsOf(d.id);
            const last = ss[ss.length - 1];
            const mine = d.assignee === me.id;
            const dl = !["accepted", "submitted"].includes(d.status) && late(d.due);
            return (
              <div key={d.id} id={`d${d.id}`} className="card" style={{ borderInlineStart: `4px solid ${D_ST[d.status][1]}` }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <h2 style={{ margin: 0 }}>🎯 {d.title}</h2>
                  <span className="row" style={{ gap: 6, alignItems: "center" }}>
                    <span style={{ color: D_ST[d.status][1], fontWeight: 700 }}>{D_ST[d.status][0]}</span>
                    <span className="pill">{name(d.assignee)}</span>
                    <span className="pill" style={{ color: dl ? "var(--bad)" : undefined }}>{dm(d.due)}{dl ? " — متأخر" : ""}</span>
                  </span>
                </div>
                {d.details && <div className="muted" style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{d.details}</div>}

                {T.filter((t) => t.deliverable_id === d.id).map((t) => taskRow(t, "work"))}
                {addTask(d.id)}

                {ss.length > 0 && (
                  <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                    {ss.map((s) => (
                      <div key={s.id} style={{ background: "var(--sunk)", borderRadius: 10, padding: 8 }}>
                        <div className="muted" style={{ fontSize: 12 }}>📥 تسليم {name(s.by)} — {hm(s.at)}</div>
                        {s.note && <div style={{ whiteSpace: "pre-wrap" }}>{s.note}</div>}
                        {(s.files.length > 0 || s.link) && (
                          <div className="row" style={{ gap: 4, marginTop: 4 }}>
                            {s.files.map((f) => <FileLink key={f} path={f} />)}
                            {s.link && <a className="pill" href={s.link} target="_blank" rel="noreferrer">🔗 اللينك</a>}
                          </div>
                        )}
                        {s.decision && (
                          <div style={{ marginTop: 4, color: s.decision === "accepted" ? "var(--good)" : "var(--bad)", fontWeight: 700 }}>
                            {s.decision === "accepted" ? "✅ اتقبل" : "↩️ رجع"} — {name(s.decided_by)}{s.reply ? `: ${s.reply}` : ""}
                          </div>
                        )}
                        {!s.decision && mgr && s === last && (
                          <form action={decideSubmission} className="row" style={{ gap: 6, marginTop: 6 }}>
                            {base("work")}{hid("sub", s.id)}
                            <input name="reply" placeholder="ملاحظتك (لازم لو هترجّعه)" style={{ flex: 1, minWidth: 200 }} />
                            <Choice name="d" opts={[{ v: "ok", label: "✅ اقبل", pri: true }, { v: "back", label: "↩️ رجّعه للتعديل" }]} />
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {d.status !== "accepted" && (mine || (mgr && d.assignee)) && d.status !== "submitted" && (
                  <details style={{ marginTop: 10 }} open={mine && (d.status === "returned" || d.status === "doing")}>
                    <summary><b>📤 سلّم</b> <span className="muted">— ملف أو صورة أو لينك + كلمتين عن اللي عملته</span></summary>
                    <form action={submitDeliverable} style={{ display: "grid", gap: 6, marginTop: 6 }}>
                      {base("work")}{hid("id", d.id)}
                      <textarea name="note" rows={2} placeholder="عملت إيه؟" />
                      <input name="link" placeholder="لينك (اختياري) — Drive، Figma، GitHub…" dir="ltr" />
                      <div className="row" style={{ gap: 6, alignItems: "center" }}>
                        <Upload project={id} />
                        <button className="btn pri">سلّم</button>
                      </div>
                    </form>
                  </details>
                )}
                {mine && ["todo", "returned"].includes(d.status) && (
                  <form action={startDeliverable} style={{ marginTop: 6 }}>{base("work")}{hid("id", d.id)}<button className="btn">▶️ بدأت فيه</button></form>
                )}

                {mgr && (
                  <details style={{ marginTop: 8 }}>
                    <summary className="muted" style={{ cursor: "pointer" }}>✏️ عدّل المخرج</summary>
                    <form action={saveDeliverable} style={{ display: "grid", gap: 6, marginTop: 6 }}>
                      {base("work")}{hid("id", d.id)}
                      <input name="title" defaultValue={d.title} required />
                      <textarea name="details" rows={2} defaultValue={d.details} />
                      <div className="row">{assigneeSel(d.assignee)}<input type="date" name="due" defaultValue={d.due ?? ""} />{phaseSel(d.phase_id)}<button className="btn pri">حفظ</button></div>
                    </form>
                    <form action={removeDeliverable} style={{ marginTop: 6 }}>{base("work")}{hid("id", d.id)}<button className="btn">🗑 شيل المخرج</button></form>
                  </details>
                )}
              </div>
            );
          })}
          </div>))}

          <div className="card">
            <h2 style={{ marginTop: 0 }}>مهام عامة</h2>
            {T.filter((t) => !t.deliverable_id).map((t) => taskRow(t, "work"))}
            {!T.some((t) => !t.deliverable_id) && <div className="muted">مفيش.</div>}
            {addTask(null)}
          </div>

          {mgr && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>➕ مخرج جديد</h2>
              {workers.length < 2 && <div className="note">ضيف الفريق الأول من تبويب «الفريق» عشان تختار المسؤول.</div>}
              <form action={saveDeliverable} style={{ display: "grid", gap: 6, maxWidth: 680 }}>
                {base("work")}
                <input name="title" required placeholder="الحاجة اللي لازم تتسلّم — مثلاً: تصميم بوستر العرض" />
                <textarea name="details" rows={2} placeholder="التفاصيل والمطلوب بالظبط (اختياري)" />
                <div className="row">{assigneeSel(null, true)}<label className="fld">آخر ميعاد<input type="date" name="due" required /></label>{phaseSel(null)}<button className="btn pri">ضيف</button></div>
              </form>
            </div>
          )}
        </>
      )}

      {tab === "chat" && (
        <div className="card">
          {member || role === "viewer" ? (
            <form action={postMessage} style={{ display: "grid", gap: 6, marginBottom: 12 }}>
              {base("chat")}
              <textarea name="body" rows={3} placeholder="اكتب رسالتك للفريق…" />
              <div className="row" style={{ gap: 10, alignItems: "center" }}>
                <span className="muted">نبّه:</span>
                {M.filter((m) => m.user_id !== me.id).map((m) => (
                  <label key={m.user_id} style={{ fontSize: 13 }}><input type="checkbox" name="mention" value={m.user_id} /> {name(m.user_id)}</label>
                ))}
              </div>
              <div className="row" style={{ gap: 6, alignItems: "center" }}>
                {D.length > 0 && (
                  <select name="deliverable" defaultValue=""><option value="">عن المشروع كله</option>{D.map((d) => <option key={d.id} value={d.id}>عن: {d.title}</option>)}</select>
                )}
                {member && <Upload project={id} />}
                <button className="btn pri">ابعت</button>
              </div>
            </form>
          ) : null}
          {((msgs ?? []) as Msg[]).map((m) => (
            <div key={m.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
              <div className="row" style={{ gap: 6, alignItems: "center" }}>
                <b>{name(m.by)}</b><span className="muted" style={{ fontSize: 12 }}>{hm(m.at)}</span>
                {m.deliverable_id && <span className="pill">🎯 {D.find((d) => d.id === m.deliverable_id)?.title ?? "مخرج"}</span>}
                {m.mentions.length > 0 && <span className="muted" style={{ fontSize: 12 }}>→ {m.mentions.map(name).join("، ")}</span>}
              </div>
              {m.body && <div style={{ whiteSpace: "pre-wrap", marginTop: 2 }}>{m.body}</div>}
              {m.files.length > 0 && <div className="row" style={{ gap: 4, marginTop: 4 }}>{m.files.map((f) => <FileLink key={f} path={f} />)}</div>}
            </div>
          ))}
          {!(msgs ?? []).length && <div className="muted">لسه مفيش نقاش.</div>}
        </div>
      )}

      {tab === "files" && (
        <div className="card">
          <table>
            <thead><tr><th>الملف</th><th>من</th><th>فين</th><th>إمتى</th></tr></thead>
            <tbody>
              {[
                ...S_.flatMap((s) => s.files.map((f) => ({ f, by: s.by, at: s.at, where: `تسليم: ${D.find((d) => d.id === s.deliverable_id)?.title ?? ""}` }))),
                ...((msgs ?? []) as Msg[]).flatMap((m) => m.files.map((f) => ({ f, by: m.by, at: m.at, where: "النقاش" }))),
              ].sort((a, b) => b.at.localeCompare(a.at)).map((x) => (
                <tr key={x.f}><td><FileLink path={x.f} /></td><td>{name(x.by)}</td><td className="muted">{x.where}</td><td className="muted">{hm(x.at)}</td></tr>
              ))}
              {!S_.some((s) => s.files.length) && !((msgs ?? []) as Msg[]).some((m) => m.files.length) && <tr><td colSpan={4} className="muted">لسه مفيش ملفات — بتترفع مع التسليم أو في النقاش.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "team" && (
        <div className="card">
          <table>
            <thead><tr><th>الاسم</th><th>الدور</th><th>مسؤول عن</th><th>{mgr ? "غيّر" : ""}</th></tr></thead>
            <tbody>
              {M.sort((a, b) => ["manager", "member", "viewer"].indexOf(a.role) - ["manager", "member", "viewer"].indexOf(b.role)).map((m) => (
                <tr key={m.user_id}>
                  <td><b>{name(m.user_id)}</b><div className="muted" style={{ fontSize: 12 }}>{people.find((x) => x.id === m.user_id)?.job ?? ""}</div></td>
                  <td>{ROLE[m.role]}</td>
                  <td className="muted">{D.filter((d) => d.assignee === m.user_id && d.status !== "accepted").length} مخرج — {T.filter((t) => t.assignee === m.user_id && !t.done_at).length} مهمة</td>
                  <td>{mgr && (
                    <form action={setMember} className="row" style={{ gap: 4 }}>
                      {base("team")}{hid("user", m.user_id)}
                      <select name="role" defaultValue={m.role}><option value="manager">مدير</option><option value="member">عضو</option><option value="viewer">متابع</option><option value="">شيله من الفريق</option></select>
                      <button className="btn">حفظ</button>
                    </form>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {mgr && (
            <form action={setMember} className="row" style={{ gap: 6, marginTop: 12 }}>
              {base("team")}
              <select name="user" required defaultValue="">
                <option value="">— ضيف موظف —</option>
                {people.filter((x) => !M.some((m) => m.user_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}{x.job ? ` — ${x.job}` : ""}</option>)}
              </select>
              <select name="role" defaultValue="member"><option value="member">عضو (بيشتغل ويسلّم)</option><option value="manager">مدير (يوزّع ويقبل)</option><option value="viewer">متابع (يشوف بس)</option></select>
              <button className="btn pri">ضيف</button>
            </form>
          )}
          <div className="note">المدير: يوزّع المخرجات والمهام ويقبل أو يرجّع التسليم. العضو: يشتغل ويسلّم ويضيف مهام لنفسه. المتابع: يشوف ويكتب في النقاش بس.</div>
        </div>
      )}

      {tab === "cal" && (
        <div className="grid2">
          <div className="card">
            <h2 style={{ marginTop: 0 }}>المواعيد والاجتماعات</h2>
            {((evts ?? []) as Evt[]).map((e) => (
              <div key={e.id} className="row" style={{ gap: 6, alignItems: "center", padding: "6px 0", borderBottom: "1px dashed var(--line)", opacity: new Date(e.starts) < new Date() ? 0.55 : 1 }}>
                <b style={{ flex: 1 }}>📅 {e.title}</b>
                <span>{new Date(e.starts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                {e.place && <span className="muted">{e.place}</span>}
                {member && <form action={saveEvent}>{base("cal")}{hid("id", e.id)}{hid("remove", "1")}{hid("title", e.title)}{hid("day", "2000-01-01")}<button className="btn" style={{ height: 26 }}>إلغاء</button></form>}
              </div>
            ))}
            {!(evts ?? []).length && <div className="muted">مفيش مواعيد.</div>}
            {member && (
              <form action={saveEvent} style={{ display: "grid", gap: 6, marginTop: 10 }}>
                {base("cal")}
                <input name="title" required placeholder="اجتماع، مراجعة، تسليم للعميل…" />
                <div className="row">
                  <label className="fld">اليوم<input type="date" name="day" required /></label>
                  <label className="fld">من<input type="time" name="from" required defaultValue="10:00" /></label>
                  <label className="fld">لحد<input type="time" name="to" /></label>
                  <label className="fld" style={{ flex: 1 }}>المكان أو اللينك<input name="place" /></label>
                </div>
                <button className="btn pri" style={{ justifySelf: "start" }}>حدد الميعاد (الفريق هيوصله إشعار)</button>
              </form>
            )}
          </div>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>مواعيد التسليم</h2>
            {[...D.filter((d) => d.due && d.status !== "accepted").map((d) => ({ k: `d${d.id}`, t: `🎯 ${d.title}`, due: d.due!, who: d.assignee })),
              ...T.filter((t) => t.due && !t.done_at).map((t) => ({ k: `t${t.id}`, t: `📝 ${t.title}`, due: t.due!, who: t.assignee }))]
              .sort((a, b) => a.due.localeCompare(b.due)).map((x) => (
                <div key={x.k} className="row" style={{ gap: 6, padding: "4px 0", borderBottom: "1px dashed var(--line)" }}>
                  <span style={{ flex: 1 }}>{x.t}</span><span className="muted">{name(x.who)}</span>
                  <b style={{ color: late(x.due) ? "var(--bad)" : undefined }}>{dm(x.due)}</b>
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === "log" && (
        <div className="card">
          {((logs ?? []) as Log[]).map((l) => (
            <div key={l.id} className="row" style={{ gap: 8, padding: "4px 0", borderBottom: "1px dashed var(--line)" }}>
              <span className="muted" style={{ width: 120, fontSize: 12 }}>{hm(l.at)}</span><b>{name(l.by)}</b><span>{l.text}</span>
            </div>
          ))}
          <div className="note">كل حركة في المشروع بتتسجل هنا باسم اللي عملها — منها بتتحسب «آخر حركة» في متابعة الناس. ({ago(prj.created_at)} من ساعة ما اتفتح)</div>
        </div>
      )}

      {tab === "info" && mgr && (
        <div className="card">
          <form action={saveProject} style={{ display: "grid", gap: 8, maxWidth: 640 }}>
            {hid("id", id)}{hid("tab", "info")}
            <label className="fld">اسم المشروع<input name="name" defaultValue={prj.name} required /></label>
            <label className="fld">الهدف<textarea name="goal" rows={2} defaultValue={prj.goal} /></label>
            <div className="row">
              <label className="fld" style={{ flex: 1 }}>القسم<input name="dept" defaultValue={prj.dept} /></label>
              <label className="fld">يبدأ<input type="date" name="starts" defaultValue={prj.starts ?? ""} /></label>
              <label className="fld">آخر ميعاد<input type="date" name="due" defaultValue={prj.due ?? ""} /></label>
              <label className="fld">الحالة<select name="status" defaultValue={prj.status}>{Object.entries(P_ST).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </div>
            <button className="btn pri" style={{ justifySelf: "start" }}>حفظ</button>
          </form>
        </div>
      )}
    </>
  );
}
