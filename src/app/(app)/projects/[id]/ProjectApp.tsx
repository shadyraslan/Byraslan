"use client";
import "../pm.css";
import { createContext, useContext, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { leftOf, paceOf, timeUsed } from "../ui";
import Gantt from "./Gantt";
import { Sheet, PeoplePicker, Attach, FileChip, Av, COLORS, PRIO, STATUS, ROLES, dd, isLate, when, ago, todayStr, useAct, type Person } from "../kit";

export type Prj = { id: number; name: string; goal: string; dept: string; status: string; starts: string | null; due: string | null; color: string; created_at: string };
export type Mem = { user_id: string; role: string };
export type Del = { id: number; phase_id: number | null; title: string; details: string; assignee: string | null; due: string | null; status: string; priority: string; sort: number; created_at?: string };
export type Tsk = { id: number; deliverable_id: number | null; title: string; assignee: string | null; due: string | null; done_at: string | null };
export type Sub = { id: number; deliverable_id: number; by: string; note: string; files: string[]; link: string; at: string; decision: string | null; reply: string; decided_by: string | null };
export type Msg = { id: number; by: string; body: string; files: string[]; mentions: string[]; at: string; deliverable_id: number | null };
export type Evt = { id: number; title: string; starts: string; ends: string | null; place: string };
export type Ph = { id: number; name: string; starts: string | null; due: string | null; sort: number };
export type Ms = { id: number; phase_id: number | null; title: string; due: string | null; reached_at: string | null; reached_by: string | null; note: string };
export type Log = { id: number; by: string | null; text: string; at: string };
type Data = { p: Prj; role: string; me: string; members: Mem[]; dels: Del[]; tasks: Tsk[]; subs: Sub[]; msgs: Msg[]; evts: Evt[]; phases: Ph[]; ms: Ms[]; log: Log[]; people: Person[] };

type C = Data & { act: ReturnType<typeof useAct>["act"]; busy: boolean; mgr: boolean; member: boolean; name: (u: string | null) => string; workers: Mem[];
  tasksOf: (id: number | null) => Tsk[]; phaseName: (id: number | null) => string | undefined; setItem: (n: number | null) => void; setSheet: (s: Sheetk) => void };
type Sheetk = null | "new" | "people" | "edit" | "phase" | "ms" | "event";
const Ctx = createContext<C>(null as unknown as C);

const COLS = ["todo", "doing", "submitted", "returned", "accepted"];
const TABS: [string, string][] = [["work", "المهام"], ["time", "📅 الخط الزمني"], ["plan", "الخطة"], ["chat", "النقاش"], ["team", "الفريق"], ["files", "الملفات"], ["log", "النشاط"]];

export default function ProjectApp(d: Data) {
  const { p, role, me, members, dels, tasks, subs, msgs, evts, phases, ms, log, people } = d;
  const router = useRouter();
  const sp = useSearchParams();
  const { act, busy, Toast } = useAct();
  // المشروع اللي خلص أو اتلغى أو اتوقف بيبقى للقراءة بس — مديره يقدر يرجّعه «شغال» من ⚙️
  const live = p.status === "active";
  const owner = role === "manager";
  const mgr = owner && live;
  const member = live && (owner || role === "member");
  const [tab, setTab] = useState(TABS.some(([k]) => k === sp.get("tab")) ? sp.get("tab")! : "work");
  const [view, setView] = useState<"board" | "list">("board");
  const [who, setWho] = useState<"all" | "me" | "late">("all");
  const [item, setItem] = useState<number | null>(sp.get("item") ? Number(sp.get("item")) : null);
  const [sheet, setSheet] = useState<Sheetk>(null);
  const name = (u: string | null) => (u ? people.find((x) => x.id === u)?.name ?? "—" : "");
  const workers = members.filter((m) => m.role !== "viewer");
  const done = dels.filter((x) => x.status === "accepted").length;
  const progress = dels.length ? Math.round((100 * done) / dels.length) : 0;
  const lateN = dels.filter((x) => !["accepted", "submitted"].includes(x.status) && isLate(x.due)).length + tasks.filter((t) => !t.done_at && isLate(t.due)).length;
  const shownDels = dels.filter((x) => who === "all" || (who === "me" ? x.assignee === me : !["accepted", "submitted"].includes(x.status) && isLate(x.due)));
  const tasksOf = (id: number | null) => tasks.filter((t) => t.deliverable_id === id);
  const phaseName = (id: number | null) => phases.find((x) => x.id === id)?.name;
  const go = (t: string) => { setTab(t); window.history.replaceState(null, "", `/projects/${p.id}?tab=${t}`); };




  const ctx: C = { ...d, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet };
  return (
    <Ctx.Provider value={ctx}>
    <div className="pm" style={{ ["--c" as string]: p.color }}>
      {/* الهيدر */}
      <div className="box" style={{ borderTop: `5px solid ${p.color}` }}>
        <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
          <Link href="/projects" className="b ghost sm" aria-label="رجوع">→</Link>
          <div className="sp">
            <h1 className="ptitle">{p.name}</h1>
            <div className="sub">{[p.dept, p.status !== "active" && { paused: "متوقف", done: "انتهى ✓", cancelled: "ملغي" }[p.status], `أنت ${ROLES.find(([k]) => k === role)?.[1] ?? "متابع"}`].filter(Boolean).join(" — ")}</div>
          </div>
          <div className="ring" style={{ ["--p" as string]: progress }}><span>{progress}%</span></div>
          {owner && <button className="b ghost sm" onClick={() => setSheet("edit")} aria-label="الإعدادات">⚙️</button>}
        </div>
        {p.goal && <div style={{ marginTop: 10, whiteSpace: "pre-wrap" }}>🎯 {p.goal}</div>}
        <div className="row" style={{ marginTop: 10 }}>
          <div className="avs" onClick={() => go("team")} style={{ cursor: "pointer" }}>{members.slice(0, 6).map((m) => <Av key={m.user_id} name={name(m.user_id)} size={28} />)}</div>
          <span className="sub">{members.length} في الفريق</span>
          <span className="sp" />
          <span className="tag">{done}/{dels.length} مخرج</span>
          {lateN > 0 && <span className="tag bad">⚠️ {lateN} متأخر</span>}
          {p.due && <span className={`tag${isLate(p.due) && p.status === "active" ? " bad" : ""}`}>🏁 {dd(p.due)}</span>}
        </div>
        {p.status === "active" && p.due && (() => {
          const used = timeUsed(p.starts ?? p.created_at, p.due); const pc = paceOf(progress, used); const lf = leftOf(p.due);
          return (
            <div className="tline" style={{ marginTop: 10 }}>
              <div className="tbar big"><i style={{ width: `${progress}%` }} />{used != null && <b style={{ insetInlineStart: `${used}%` }} />}</div>
              <div className="row" style={{ fontSize: 13 }}>
                <b>الإنجاز {progress}%</b>
                {used != null && <span className="sub">· مرّ من الوقت {used}% (الخط الأسود)</span>}
                <span className={lf.late ? "bad-t" : "sub"}>· {lf.t}</span>
                <span className="sp" />
                {pc && <span className={`tag ${pc.k}`}>{pc.t}</span>}
              </div>
            </div>
          );
        })()}
      </div>

      {!live && (
        <div className="box" style={{ borderColor: "var(--bad)", background: "color-mix(in srgb, var(--bad) 8%, var(--panel))" }}>
          <b>🔒 هذا المشروع {({ paused: "متوقف", done: "انتهى", cancelled: "ملغي" } as Record<string, string>)[p.status]} — للقراءة فقط.</b>
          <div className="sub">محدش يقدر يضيف ناس أو يكتب أو يسلّم فيه.{owner ? " إذا أردت إعادته افتح ⚙️ واجعل حالته «نشط»." : ""}</div>
          {owner && <button className="b sm" style={{ marginTop: 8 }} onClick={() => setSheet("edit")}>⚙️ رجّعه شغال</button>}
        </div>
      )}
      <div className="tabs"><div className="chips">
        {TABS.map(([k, l]) => (
          <button key={k} className={`chip${tab === k ? " on" : ""}`} onClick={() => go(k)}>
            {l}{k === "chat" && msgs.length > 0 && <span className="n">{msgs.length}</span>}{k === "team" && <span className="n">{members.length}</span>}
          </button>
        ))}
      </div></div>

      {/* ===== المهام ===== */}
      {tab === "work" && (
        <>
          <div className="row" style={{ marginBottom: 8 }}>
            <div className="seg">
              <button className={view === "board" ? "on" : ""} onClick={() => setView("board")}>▦ لوحة</button>
              <button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>☰ قايمة</button>
            </div>
            <div className="seg">
              <button className={who === "all" ? "on" : ""} onClick={() => setWho("all")}>الكل</button>
              <button className={who === "me" ? "on" : ""} onClick={() => setWho("me")}>الخاصة بي</button>
              <button className={who === "late" ? "on" : ""} onClick={() => setWho("late")}>متأخر</button>
            </div>
          </div>

          {!dels.length && (
            <div className="box empty">
              <b>{mgr ? "قسّم المشروع لمخرجات" : "لا توجد مخرجات بعد"}</b>
              {mgr ? "كل مخرج = شيء يجب تسليمه، له مسؤول وموعد. المسؤول يسلّمه بدليل وأنت تقبل أو تُرجع." : "مدير المشروع سيحدد المطلوب قريباً."}
              {mgr && <div style={{ marginTop: 12 }}><button className="b y" onClick={() => setSheet("new")}>＋ أول مخرج</button></div>}
            </div>
          )}

          {dels.length > 0 && view === "board" && (
            <div className="board">
              {COLS.map((c) => {
                const L = shownDels.filter((x) => x.status === c);
                return (
                  <div key={c} className="col">
                    <header><span className="dot" style={{ background: STATUS[c][2] }} />{STATUS[c][0]}<span className="sub">{L.length}</span></header>
                    {L.map((x) => <DelCard key={x.id} x={x} />)}
                    {!L.length && <div className="sub" style={{ textAlign: "center", padding: 10 }}>—</div>}
                  </div>
                );
              })}
            </div>
          )}

          {dels.length > 0 && view === "list" && (
            [...phases.map((ph) => ({ ph, L: shownDels.filter((x) => x.phase_id === ph.id) })), { ph: null as Ph | null, L: shownDels.filter((x) => !x.phase_id) }]
              .filter((g) => g.L.length).map((g) => (
                <div key={g.ph?.id ?? 0} className="box">
                  <h3>{g.ph ? `📍 ${g.ph.name}` : phases.length ? "من غير مرحلة" : "المخرجات"} <span className="sub">{g.L.filter((x) => x.status === "accepted").length}/{g.L.length}</span></h3>
                  {g.L.map((x) => (
                    <div key={x.id} className="it" onClick={() => setItem(x.id)}>
                      <span className="dot" style={{ background: STATUS[x.status][2] }} />
                      <div className="sp"><div className="tt">{x.title}</div>
                        <div className="row" style={{ marginTop: 3 }}><span className={`tag ${STATUS[x.status][1]}`}>{STATUS[x.status][0]}</span>{x.priority !== "normal" && <span className={`tag ${PRIO[x.priority][1]}`}>{PRIO[x.priority][0]}</span>}</div></div>
                      {x.assignee && <Av name={name(x.assignee)} size={26} />}
                      {x.due && <span className={`tag${!["accepted", "submitted"].includes(x.status) && isLate(x.due) ? " bad" : ""}`}>{dd(x.due)}</span>}
                    </div>
                  ))}
                </div>
              ))
          )}

          <div className="box">
            <h3>خطوات عامة <span className="sub">غير تابع لمخرج معيّن</span></h3>
            {tasksOf(null).map((t) => <TaskLine key={t.id} t={t} />)}
            {!tasksOf(null).length && <div className="sub">لا يوجد.</div>}
            <AddTask deliverable={null} />
          </div>
          {mgr && <button className="fab" onClick={() => setSheet("new")} aria-label="مخرج جديد">＋</button>}
        </>
      )}

      {/* ===== الخطة: المراحل والمعالم والمواعيد ===== */}
      {tab === "time" && <Gantt p={p} dels={dels} phases={phases} ms={ms} name={name} open={(id) => setItem(id)} />}

      {tab === "plan" && (
        <>
          <div className="box">
            <h3>المراحل {mgr && <button className="b sm" onClick={() => setSheet("phase")}>＋ مرحلة</button>}</h3>
            {phases.length ? (
              <div className="board" style={{ gridAutoColumns: "minmax(220px,1fr)" }}>
                {phases.map((ph, i) => {
                  const L = dels.filter((x) => x.phase_id === ph.id);
                  const ok = L.filter((x) => x.status === "accepted").length;
                  const full = L.length > 0 && ok === L.length;
                  return (
                    <div key={ph.id} className="ph" style={{ borderColor: full ? "var(--good)" : !full && isLate(ph.due) ? "var(--bad)" : undefined }}>
                      <span className="sub">المرحلة {i + 1}</span>
                      <b>{full ? "✓ " : ""}{ph.name}</b>
                      {(ph.starts || ph.due) && <span className="sub">{ph.starts ? dd(ph.starts) : "…"} ← {ph.due ? dd(ph.due) : "…"}</span>}
                      <div className="bar"><i style={{ width: `${L.length ? (100 * ok) / L.length : 0}%` }} /></div>
                      <span className="sub">{ok} من {L.length} مخرج</span>
                      {ms.filter((m) => m.phase_id === ph.id).map((m) => <span key={m.id} className={`tag${m.reached_at ? " good" : isLate(m.due) ? " bad" : ""}`}>{m.reached_at ? "🏁" : "◆"} {m.title}</span>)}
                      {mgr && <PhaseEdit ph={ph} />}
                    </div>
                  );
                })}
              </div>
            ) : <div className="sub">لا توجد مراحل. إذا كان المشروع كبيراً قسّمه (تجهيز ← تنفيذ ← تسليم) — كل مخرج يوضع في مرحلة.</div>}
          </div>

          <div className="box">
            <h3>المعالم ◆ {mgr && <button className="b sm" onClick={() => setSheet("ms")}>＋ مَعلَم</button>}</h3>
            {ms.map((m) => <MsLine key={m.id} m={m} />)}
            {!ms.length && <div className="sub">المَعلَم = نقطة مهمة بموعد (استلام المحل، أول يوم تشغيل…). المدير يعلّمها «تحقق» ويصل الفريق إشعار.</div>}
          </div>

          <div className="box">
            <h3>المواعيد والاجتماعات {member && <button className="b sm" onClick={() => setSheet("event")}>＋ موعد</button>}</h3>
            {evts.map((e) => (
              <div key={e.id} className="it" style={{ cursor: "default", opacity: new Date(e.starts) < new Date() ? 0.5 : 1 }}>
                <span style={{ fontSize: 18 }}>📅</span>
                <div className="sp"><div className="tt">{e.title}</div><div className="sub">{when(e.starts)}{e.place ? ` — ${e.place}` : ""}</div></div>
                {member && <button className="b ghost sm" onClick={() => act("project_event_save", { p_id: e.id, p_project: p.id, p_title: e.title, p_starts: e.starts, p_ends: null, p_place: "", p_remove: true }, "ملغي")}>✕</button>}
              </div>
            ))}
            {!evts.length && <div className="sub">لا توجد مواعيد.</div>}
          </div>
        </>
      )}

      {tab === "chat" && <Chat deliverable={null} member={member} />}

      {/* ===== الفريق ===== */}
      {tab === "team" && (
        <div className="box">
          <h3>الفريق {mgr && <button className="b y sm" onClick={() => setSheet("people")}>＋ ضيف ناس</button>}</h3>
          {[...members].sort((a, b) => ["manager", "member", "viewer"].indexOf(a.role) - ["manager", "member", "viewer"].indexOf(b.role)).map((m) => {
            const open = dels.filter((x) => x.assignee === m.user_id && x.status !== "accepted").length + tasks.filter((t) => t.assignee === m.user_id && !t.done_at).length;
            const last = log.find((l) => l.by === m.user_id);
            return (
              <div key={m.user_id} className="mrow">
                <Av name={name(m.user_id)} size={36} />
                <div style={{ minWidth: 0 }}><b>{name(m.user_id)}</b><div className="sub">{people.find((x) => x.id === m.user_id)?.job ?? ""}{people.find((x) => x.id === m.user_id)?.job ? " — " : ""}عليه {open} — آخر حركة {ago(last?.at)}</div></div>
                {mgr ? <button className="b ghost sm" onClick={() => confirm(`تشيل ${name(m.user_id)} من الفريق؟`) && act("project_member_set", { p_project: p.id, p_user: m.user_id, p_role: "" }, "تمت الإزالة")} aria-label="إزالة">✕</button>
                  : <span className="tag">{ROLES.find(([k]) => k === m.role)?.[1]}</span>}
                {mgr && <div className="seg">{ROLES.map(([k, l]) => <button key={k} className={m.role === k ? "on" : ""} onClick={() => m.role !== k && act("project_member_set", { p_project: p.id, p_user: m.user_id, p_role: k }, "تم تغيير الدور")}>{l}</button>)}</div>}
              </div>
            );
          })}
          <div className="sub" style={{ marginTop: 8 }}>{ROLES.map(([, l, x]) => `${l}: ${x}`).join(" — ")}</div>
        </div>
      )}

      {tab === "files" && (
        <div className="box">
          <h3>كل ملفات المشروع</h3>
          {member && <FilesUpload />}
          {[...subs.flatMap((s) => s.files.map((f) => ({ f, by: s.by, at: s.at, w: dels.find((x) => x.id === s.deliverable_id)?.title ?? "" }))),
            ...msgs.flatMap((m) => m.files.map((f) => ({ f, by: m.by, at: m.at, w: "النقاش" })))]
            .sort((a, b) => b.at.localeCompare(a.at)).map((x) => (
              <div key={x.f} className="it" style={{ cursor: "default" }}><FileChip path={x.f} /><span className="sp sub">{x.w}</span><span className="sub">{name(x.by)} — {when(x.at)}</span></div>
            ))}
          {!subs.some((s) => s.files.length) && !msgs.some((m) => m.files.length) && <div className="empty">الملفات تتجمع هنا من التسليمات والنقاش.</div>}
        </div>
      )}

      {tab === "log" && (
        <div className="box">
          <h3>كل حركة في المشروع</h3>
          {log.map((l) => (
            <div key={l.id} className="it" style={{ cursor: "default" }}><Av name={name(l.by)} size={26} /><div className="sp"><b>{name(l.by)}</b> {l.text}</div><span className="sub">{when(l.at)}</span></div>
          ))}
        </div>
      )}

      {/* ===== الشيتات ===== */}
      {item !== null && dels.some((x) => x.id === item) && <ItemSheet x={dels.find((x) => x.id === item)!} onClose={() => setItem(null)} />}
      {sheet === "new" && <NewItem onClose={() => setSheet(null)} />}
      {sheet === "people" && <AddPeople onClose={() => setSheet(null)} />}
      {sheet === "edit" && <EditProject onClose={() => setSheet(null)} />}
      {sheet === "phase" && <PhaseSheet onClose={() => setSheet(null)} />}
      {sheet === "ms" && <MsSheet onClose={() => setSheet(null)} />}
      {sheet === "event" && <EventSheet onClose={() => setSheet(null)} />}
      <Toast />
    </div>
    </Ctx.Provider>
  );

}

function DelCard({ x }: { x: Del }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const ts = tasksOf(x.id);
  const late = !["accepted", "submitted"].includes(x.status) && isLate(x.due);
  const cm = msgs.filter((m) => m.deliverable_id === x.id).length;
  return (
    <div className="card2" style={{ ["--c" as string]: STATUS[x.status][2] }} onClick={() => setItem(x.id)}>
      <div className="tt">{x.title}</div>
      <div className="row">
        {x.priority !== "normal" && <span className={`tag ${PRIO[x.priority][1]}`}>{x.priority === "urgent" ? "🔥 " : ""}{PRIO[x.priority][0]}</span>}
        {phaseName(x.phase_id) && <span className="tag">📍 {phaseName(x.phase_id)}</span>}
        {ts.length > 0 && <span className="tag">☑ {ts.filter((t) => t.done_at).length}/{ts.length}</span>}
        {cm > 0 && <span className="tag">💬 {cm}</span>}
      </div>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        {x.assignee ? <><Av name={name(x.assignee)} size={24} /><span className="sub" style={{ fontSize: 12.5 }}>{name(x.assignee)}</span></> : <span className="sub">من غير مسؤول</span>}
        <span className="sp" />
        {x.due && <span className={`tag${late ? " bad" : x.due === todayStr() ? " warn" : ""}`}>{dd(x.due)}</span>}
      </div>
    </div>
  );
};


function TaskLine({ t }: { t: Tsk }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const can = mgr || (t.assignee === me && member);
  return (
    <div className="it" style={{ cursor: "default" }}>
      <button className={`ck${t.done_at ? " on" : ""}`} disabled={!can || busy} onClick={() => act("task_done", { p_id: t.id, p_done: !t.done_at })}>✓</button>
      <span className="sp" style={{ textDecoration: t.done_at ? "line-through" : undefined, color: t.done_at ? "var(--muted)" : undefined }}>{t.title}</span>
      {t.assignee && <Av name={name(t.assignee)} size={24} />}
      {t.due && <span className={`tag${!t.done_at && isLate(t.due) ? " bad" : ""}`}>{dd(t.due)}</span>}
      {can && !t.done_at && <button className="b ghost sm" onClick={() => act("task_remove", { p_id: t.id })} aria-label="إزالة">✕</button>}
    </div>
  );
};


function AddTask({ deliverable }: { deliverable: number | null }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [t, setT] = useState("");
  const [a, setA] = useState(me);
  const [due, setDue] = useState("");
  if (!member) return null;
  const add = () => t.trim().length > 1 && act("task_save", { p_id: null, p_project: p.id, p_deliverable: deliverable, p_title: t, p_assignee: mgr ? a || null : me, p_due: due || null }).then((ok) => ok && setT(""));
  return (
    <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
      <input placeholder="＋ خطوة جديدة… (Enter)" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      {t && (
        <div className="row" style={{ flexWrap: "nowrap" }}>
          {mgr && <select value={a} onChange={(e) => setA(e.target.value)}>{workers.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}</select>}
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <button className="b k sm" onClick={add}>ضيف</button>
        </div>
      )}
    </div>
  );
};


function PhaseEdit({ ph }: { ph: Ph }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [o, setO] = useState(false);
  const [f, setF] = useState({ name: ph.name, starts: ph.starts ?? "", due: ph.due ?? "" });
  if (!o) return <button className="b ghost sm" style={{ justifySelf: "start" }} onClick={() => setO(true)}>✏️ عدّل</button>;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input type="date" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} />
      <input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
      <div className="row">
        <button className="b k sm" onClick={() => act("phase_save", { p_id: ph.id, p_project: p.id, p_name: f.name, p_starts: f.starts || null, p_due: f.due || null, p_sort: null, p_remove: false }, "تم الحفظ").then((ok) => ok && setO(false))}>حفظ</button>
        <button className="b r sm" onClick={() => confirm("هل تريد إزالة المرحلة؟ ستبقى مخرجاتها بدون مرحلة") && act("phase_save", { p_id: ph.id, p_project: p.id, p_name: ph.name, p_starts: null, p_due: null, p_sort: null, p_remove: true }, "تمت الإزالة")}>شيلها</button>
      </div>
    </div>
  );
}

function MsLine({ m }: { m: Ms }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [note, setNote] = useState("");
  const late = !m.reached_at && isLate(m.due);
  return (
    <div className="it" style={{ cursor: "default", flexWrap: "wrap" }}>
      <span style={{ fontSize: 20, color: m.reached_at ? "var(--good)" : late ? "var(--bad)" : "#d97706" }}>{m.reached_at ? "🏁" : "◆"}</span>
      <div className="sp" style={{ minWidth: 160 }}><div className="tt">{m.title}</div>
        <div className="sub">{m.reached_at ? `تحقق ${when(m.reached_at)} — ${name(m.reached_by)}${m.note ? ` (${m.note})` : ""}` : `${m.due ? dd(m.due) : "بدون موعد"}${late ? " — متأخر" : ""}`}{phaseName(m.phase_id) ? ` — 📍 ${phaseName(m.phase_id)}` : ""}</div></div>
      {mgr && (m.reached_at
        ? <button className="b sm" onClick={() => act("milestone_reach", { p_id: m.id, p_reached: false, p_note: "" }, "أُعيد إلى غير متحقق")}>رجّعه</button>
        : <div className="row" style={{ flexWrap: "nowrap" }}><input placeholder="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: 120, minHeight: 34 }} />
            <button className="b g sm" onClick={() => act("milestone_reach", { p_id: m.id, p_reached: true, p_note: note }, "🏁 تحقق")}>تحقق</button></div>)}
      {mgr && <button className="b ghost sm" onClick={() => confirm("تشيل المَعلَم؟") && act("milestone_save", { p_id: m.id, p_project: p.id, p_phase: null, p_title: m.title, p_due: null, p_remove: true })}>✕</button>}
    </div>
  );
}

function ItemSheet({ x, onClose }: { x: Del; onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const mine = x.assignee === me;
  const ss = subs.filter((s) => s.deliverable_id === x.id);
  const last = ss[ss.length - 1];
  const [f, setF] = useState({ title: x.title, details: x.details, assignee: x.assignee ?? "", due: x.due ?? "", phase: x.phase_id ? String(x.phase_id) : "" });
  const dirty = f.title !== x.title || f.details !== x.details || f.assignee !== (x.assignee ?? "") || f.due !== (x.due ?? "") || f.phase !== (x.phase_id ? String(x.phase_id) : "");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [reply, setReply] = useState("");
  const canSubmit = p.status === "active" && x.status !== "accepted" && x.status !== "submitted" && (mine || (member && !x.assignee) || mgr);
  const save = () => act("deliverable_save", { p_id: x.id, p_project: p.id, p_title: f.title, p_details: f.details, p_assignee: f.assignee || null, p_due: f.due || null, p_sort: null, p_phase: f.phase ? Number(f.phase) : null }, "تم الحفظ");
  return (
    <Sheet title={<span className="row"><span className={`tag ${STATUS[x.status][1]}`}>{STATUS[x.status][0]}</span><span>🎯 المخرج</span></span>} onClose={onClose}
      foot={mgr ? <>
        <button className="b r sm" onClick={() => confirm("هل تريد إزالة هذا المخرج وخطواته؟") && act("deliverable_remove", { p_id: x.id }, "تمت الإزالة").then((ok) => ok && onClose())}>🗑</button>
        <span className="sp" />
        {dirty && <button className="b k" disabled={busy} onClick={save}>حفظ التعديلات</button>}
      </> : undefined}>
      {mgr ? <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} style={{ fontSize: 18, fontWeight: 800 }} /> : <h2 style={{ margin: 0 }}>{x.title}</h2>}

      <div className="kv" style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "10px 12px", alignItems: "center" }}>
        <span className="sub">المسؤول</span>
        {mgr ? <select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}><option value="">من غير مسؤول</option>{workers.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}</select>
          : <span className="row">{x.assignee && <Av name={name(x.assignee)} size={26} />}{name(x.assignee) || "—"}</span>}
        <span className="sub">آخر موعد</span>
        {mgr ? <input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /> : <span className={isLate(x.due) && x.status !== "accepted" ? "tag bad" : ""}>{x.due ? dd(x.due) : "—"}</span>}
        {phases.length > 0 && <><span className="sub">المرحلة</span>
          {mgr ? <select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}><option value="">من غير مرحلة</option>{phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}</select> : <span>{phaseName(x.phase_id) ?? "—"}</span>}</>}
        <span className="sub">الأولوية</span>
        {mgr ? <div className="prio">{["low", "normal", "high", "urgent"].map((k) => <button key={k} className={x.priority === k ? "on" : ""} onClick={() => act("deliverable_priority", { p_id: x.id, p_priority: k })}>{PRIO[k][0]}</button>)}</div>
          : <span className={`tag ${PRIO[x.priority][1]}`}>{PRIO[x.priority][0]}</span>}
      </div>

      <label className="f">التفاصيل والمطلوب بالظبط
        {mgr ? <textarea value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} placeholder="اكتب المطلوب، المواصفات، أي لينكات…" /> : <div style={{ color: "var(--ink)", whiteSpace: "pre-wrap", fontWeight: 400 }}>{x.details || "—"}</div>}
      </label>

      <div className="box" style={{ marginBottom: 0 }}>
        <h3>الخطوات <span className="sub">{tasksOf(x.id).filter((t) => t.done_at).length}/{tasksOf(x.id).length}</span></h3>
        {tasksOf(x.id).map((t) => <TaskLine key={t.id} t={t} />)}
        <AddTask deliverable={x.id} />
      </div>

      {mine && p.status === "active" && ["todo", "returned"].includes(x.status) && (
        <button className="b k" onClick={() => act("deliverable_start", { p_id: x.id }, "تمام — المدير شايف إنك بدأت")}>▶ بدأت فيه</button>
      )}

      {ss.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <b>التسليمات</b>
          {ss.map((s) => (
            <div key={s.id} className="box" style={{ marginBottom: 0, borderInlineStart: `4px solid ${s.decision === "accepted" ? "var(--good)" : s.decision === "returned" ? "var(--bad)" : "#d97706"}` }}>
              <div className="row"><Av name={name(s.by)} size={24} /><b>{name(s.by)}</b><span className="sub">{when(s.at)}</span></div>
              {s.note && <div style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{s.note}</div>}
              <div className="row" style={{ marginTop: 6 }}>{s.files.map((fp) => <FileChip key={fp} path={fp} />)}{s.link && <a className="tag blue" href={s.link} target="_blank" rel="noreferrer">🔗 اللينك</a>}</div>
              {s.decision && <div style={{ marginTop: 6, fontWeight: 700, color: s.decision === "accepted" ? "var(--good)" : "var(--bad)" }}>{s.decision === "accepted" ? "✅ تم القبول" : "↩️ رجع"} — {name(s.decided_by)}{s.reply ? `: ${s.reply}` : ""}</div>}
              {!s.decision && mgr && s === last && (
                <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                  <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="ملاحظتك — إلزامية إذا ستُرجعه" style={{ minHeight: 60 }} />
                  <div className="row">
                    <button className="b g" disabled={busy} onClick={() => act("deliverable_decide", { p_sub: s.id, p_accept: true, p_reply: reply }, "تم القبول ✅")}>✅ اقبل</button>
                    <button className="b r" disabled={busy} onClick={() => act("deliverable_decide", { p_sub: s.id, p_accept: false, p_reply: reply }, "رجع بملاحظتك")}>↩️ رجّعه للتعديل</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {canSubmit && (
        <div className="box" style={{ marginBottom: 0, borderColor: "var(--y)" }}>
          <h3>📤 سلّم {x.status === "returned" && <span className="tag bad">رجع لك — شوف الملاحظة فوق</span>}</h3>
          <div style={{ display: "grid", gap: 8 }}>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="عملت إيه؟" style={{ minHeight: 70 }} />
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="لينك (اختياري) — Drive، Figma، GitHub…" dir="ltr" />
            <Attach project={p.id} files={files} setFiles={setFiles} />
            <button className="b y" disabled={busy} onClick={() => act("deliverable_submit", { p_id: x.id, p_note: note, p_files: files, p_link: link }, "تم التسليم — وصل إشعار للمدير").then((ok) => ok && (setNote(""), setLink(""), setFiles([])))}>سلّم</button>
          </div>
        </div>
      )}

      <Chat deliverable={x.id} member={member} />
    </Sheet>
  );
}

function NewItem({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [f, setF] = useState({ title: "", details: "", assignee: "", due: "", phase: "", priority: "normal" });
  const save = (again: boolean) => act("deliverable_save", { p_id: null, p_project: p.id, p_title: f.title, p_details: f.details, p_assignee: f.assignee || null, p_due: f.due || null, p_sort: null, p_phase: f.phase ? Number(f.phase) : null }, "تمت الإضافة — ووصل إشعار للمسؤول",
    (id) => f.priority !== "normal" && act("deliverable_priority", { p_id: id, p_priority: f.priority })).then((ok) => ok && (again ? setF({ ...f, title: "", details: "" }) : onClose()));
  return (
    <Sheet title="مخرج جديد" onClose={onClose} foot={<><button className="b" disabled={busy} onClick={() => save(true)}>حفظ وإضافة آخر</button><span className="sp" /><button className="b y" disabled={busy} onClick={() => save(false)}>حفظ</button></>}>
      <label className="f">ما الذي يجب تسليمه؟<input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثلاً: تصميم بوستر الافتتاح" /></label>
      <label className="f">التفاصيل<textarea value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} placeholder="المواصفات، المقاسات، أي شيء يحتاج المسؤول معرفته" /></label>
      <label className="f">المسؤول<select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}><option value="">اختار من الفريق</option>{workers.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}</select></label>
      {workers.length < 2 && <div className="sub">الفريق ما زال فارغاً — <a style={{ textDecoration: "underline", cursor: "pointer" }} onClick={() => { onClose(); setSheet("people"); }}>ضيف ناس الأول</a></div>}
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label className="f" style={{ flex: 1 }}>آخر موعد<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
        {phases.length > 0 && <label className="f" style={{ flex: 1 }}>المرحلة<select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}><option value="">من غير</option>{phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}</select></label>}
      </div>
      <div className="f" style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>الأولوية
        <div className="prio">{["low", "normal", "high", "urgent"].map((k) => <button key={k} className={f.priority === k ? "on" : ""} onClick={() => setF({ ...f, priority: k })}>{PRIO[k][0]}</button>)}</div></div>
    </Sheet>
  );
}

function AddPeople({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [pick, setPick] = useState<string[]>([]);
  const [r, setR] = useState("member");
  const add = async () => {
    for (const u of pick) if (!(await act("project_member_set", { p_project: p.id, p_user: u, p_role: r }))) return;
    onClose();
  };
  return (
    <Sheet title="ضيف ناس للفريق" onClose={onClose} foot={<><span className="sub">{pick.length} مختارين</span><span className="sp" /><button className="b y" disabled={!pick.length || busy} onClick={add}>ضيفهم</button></>}>
      <div className="f" style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>سيدخلون بدور
        <div className="seg">{ROLES.map(([k, l]) => <button key={k} className={r === k ? "on" : ""} onClick={() => setR(k)}>{l}</button>)}</div>
        <span className="sub">{ROLES.find(([k]) => k === r)?.[2]} — وتقدر تغيّر دور أي حد بعدين.</span>
      </div>
      <PeoplePicker people={people} picked={pick} onPick={(u) => setPick(pick.includes(u) ? pick.filter((x) => x !== u) : [...pick, u])} exclude={members.map((m) => m.user_id)} />
    </Sheet>
  );
}

function EditProject({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [f, setF] = useState({ name: p.name, goal: p.goal, dept: p.dept, starts: p.starts ?? "", due: p.due ?? "", status: p.status });
  const save = async () => {
    if (!(await act("project_save", { p_id: p.id, p_name: f.name, p_goal: f.goal, p_dept: f.dept, p_starts: f.starts || null, p_due: f.due || null, p_status: f.status }, "تم الحفظ"))) return;
    onClose();
  };
  return (
    <Sheet title="بيانات المشروع" onClose={onClose} foot={<button className="b y" disabled={busy} onClick={save}>حفظ</button>}>
      <label className="f">الاسم<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="f">الهدف<textarea value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></label>
      <label className="f">القسم<input value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} /></label>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label className="f" style={{ flex: 1 }}>يبدأ<input type="date" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></label>
        <label className="f" style={{ flex: 1 }}>آخر موعد<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
      </div>
      <div className="f" style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>الحالة
        <div className="seg">{[["active", "شغال"], ["paused", "متوقف"], ["done", "انتهى"], ["cancelled", "ملغي"]].map(([k, l]) => <button key={k} className={f.status === k ? "on" : ""} onClick={() => setF({ ...f, status: k })}>{l}</button>)}</div></div>
      <div className="f" style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>اللون
        <div className="row">{COLORS.map((c) => <button key={c} onClick={() => act("project_style", { p_id: p.id, p_color: c })} style={{ width: 32, height: 32, borderRadius: "50%", background: c, border: p.color === c ? "3px solid var(--ink)" : "3px solid transparent", cursor: "pointer" }} />)}</div></div>
    </Sheet>
  );
}

function PhaseSheet({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [f, setF] = useState({ name: "", starts: "", due: "" });
  return (
    <Sheet title="مرحلة جديدة" onClose={onClose} foot={<button className="b y" disabled={busy} onClick={() => act("phase_save", { p_id: null, p_project: p.id, p_name: f.name, p_starts: f.starts || null, p_due: f.due || null, p_sort: null, p_remove: false }, "تمت الإضافة").then((ok) => ok && onClose())}>ضيف</button>}>
      <label className="f">اسم المرحلة<input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثلاً: التجهيزات" /></label>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label className="f" style={{ flex: 1 }}>من<input type="date" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></label>
        <label className="f" style={{ flex: 1 }}>حتى<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
      </div>
    </Sheet>
  );
}

function MsSheet({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [f, setF] = useState({ title: "", due: "", phase: "" });
  return (
    <Sheet title="مَعلَم جديد ◆" onClose={onClose} foot={<button className="b y" disabled={busy} onClick={() => act("milestone_save", { p_id: null, p_project: p.id, p_phase: f.phase ? Number(f.phase) : null, p_title: f.title, p_due: f.due || null, p_remove: false }, "تمت الإضافة").then((ok) => ok && onClose())}>ضيف</button>}>
      <label className="f">المَعلَم<input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثلاً: استلام المحل" /></label>
      <label className="f">ميعاده<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
      {phases.length > 0 && <label className="f">تبع مرحلة<select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}><option value="">المشروع كله</option>{phases.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}</select></label>}
    </Sheet>
  );
}

function EventSheet({ onClose }: { onClose: () => void }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const [f, setF] = useState({ title: "", day: todayStr(), from: "10:00", to: "", place: "" });
  const iso = (t: string) => `${f.day}T${t}:00+02:00`;
  return (
    <Sheet title="موعد أو اجتماع" onClose={onClose} foot={<button className="b y" disabled={busy} onClick={() => act("project_event_save", { p_id: null, p_project: p.id, p_title: f.title, p_starts: iso(f.from), p_ends: f.to ? iso(f.to) : null, p_place: f.place, p_remove: false }, "تم التحديد — وصل إشعار للفريق").then((ok) => ok && onClose())}>حدده</button>}>
      <label className="f">إيه؟<input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="اجتماع متابعة، مراجعة التصميم…" /></label>
      <label className="f">اليوم<input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></label>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label className="f" style={{ flex: 1 }}>من<input type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="f" style={{ flex: 1 }}>حتى<input type="time" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
      </div>
      <label className="f">المكان أو لينك الاجتماع<input value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
    </Sheet>
  );
}

function Chat({ deliverable, member: canWrite }: { deliverable: number | null; member: boolean }) {
  const { p, role, me, members, dels, tasks, subs, msgs, phases, ms, log, people, act, busy, mgr, member, name, workers, tasksOf, phaseName, setItem, setSheet } = useContext(Ctx);
  const L = useMemo(() => msgs.filter((m) => (deliverable ? m.deliverable_id === deliverable : true)).slice().reverse(), [msgs, deliverable]);
  const [body, setBody] = useState("");
  const [men, setMen] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [at, setAt] = useState(false);
  const send = () => act("project_post", { p_project: p.id, p_body: body, p_files: files, p_mentions: men, p_deliverable: deliverable, p_task: null }).then((ok) => ok && (setBody(""), setMen([]), setFiles([]), setAt(false)));
  return (
    <div className="box" style={deliverable ? { marginBottom: 0 } : undefined}>
      <h3>{deliverable ? "💬 النقاش حول هذا المخرج" : "النقاش"}</h3>
      <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
        {L.map((m) => (
          <div key={m.id} className={`msg${m.by === me ? " me" : ""}`}>
            <div className="row"><b style={{ fontSize: 13 }}>{name(m.by)}</b><span className="sub" style={{ fontSize: 11.5 }}>{when(m.at)}</span>
              {!deliverable && m.deliverable_id && <a className="tag" style={{ cursor: "pointer" }} onClick={() => setItem(m.deliverable_id)}>🎯 {dels.find((x) => x.id === m.deliverable_id)?.title}</a>}</div>
            {m.mentions.length > 0 && <div className="sub" style={{ fontSize: 12 }}>@ {m.mentions.map(name).join("، ")}</div>}
            {m.body && <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>}
            {m.files.length > 0 && <div className="row">{m.files.map((f) => <FileChip key={f} path={f} />)}</div>}
          </div>
        ))}
        {!L.length && <div className="sub">{deliverable ? "اسأل أو وضّح أي شيء هنا — وسيراه المسؤول." : "ابدأ النقاش مع الفريق."}</div>}
      </div>
      {(canWrite || (role === "viewer" && p.status === "active")) && (
        <div style={{ display: "grid", gap: 8 }}>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالة…" style={{ minHeight: 60 }} />
          {at && (
            <div className="chips" style={{ flexWrap: "wrap" }}>
              {members.filter((m) => m.user_id !== me).map((m) => (
                <button key={m.user_id} className={`chip${men.includes(m.user_id) ? " on" : ""}`} onClick={() => setMen(men.includes(m.user_id) ? men.filter((x) => x !== m.user_id) : [...men, m.user_id])}>@{name(m.user_id)}</button>
              ))}
            </div>
          )}
          <div className="row">
            <button className={`b sm${men.length ? " k" : ""}`} onClick={() => setAt(!at)}>@ نبّه{men.length ? ` (${men.length})` : ""}</button>
            {canWrite && <Attach project={p.id} files={files} setFiles={setFiles} />}
            <span className="sp" />
            <button className="b y sm" disabled={busy || (!body.trim() && !files.length)} onClick={send}>إرسال</button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilesUpload() {
  const { p, act, busy } = useContext(Ctx);
  const [files, setFiles] = useState<string[]>([]);
  const [note, setNote] = useState("");
  return (
    <div style={{ display: "grid", gap: 8, marginBottom: 12, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
      <Attach project={p.id} files={files} setFiles={setFiles} />
      {files.length > 0 && (
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="كلمة عن الملفات (اختياري)" />
          <button className="b y sm" disabled={busy} onClick={() => act("project_post", { p_project: p.id, p_body: note, p_files: files, p_mentions: [], p_deliverable: null, p_task: null }, "تم الرفع").then((ok) => ok && (setFiles([]), setNote("")))}>حفظ</button>
        </div>
      )}
    </div>
  );
}
