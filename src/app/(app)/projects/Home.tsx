"use client";
import "./pm.css";
import { useState } from "react";
import Link from "next/link";
import NewProject from "./NewProject";
import { Av, STATUS, dd, isLate, ago, useAct, type Person } from "./kit";
import { leftOf, paceOf, timeUsed } from "./ui";

export type PRow = { id: number; name: string; goal: string; dept: string; status: string; starts: string | null; due: string | null; my_role: string | null; managers: string | null;
  members: number; d_total: number; d_done: number; d_waiting: number; d_late: number; t_open: number; t_late: number; last_at: string | null; progress: number;
  phase: string | null; phases: number; next_ms: string | null; next_ms_due: string | null; ms_late: number; color: string; team: string[] };
export type Work = {
  deliverables: { id: number; project_id: number; project: string; title: string; due: string | null; status: string; last_reply: string | null }[];
  tasks: { id: number; project_id: number; project: string; title: string; due: string | null; deliverable: string | null }[];
  events: { id: number; project_id: number; project: string; title: string; starts: string; place: string }[];
};

/** الصفحة الرئيسية للمشاريع: شغلي (النهارده / متأخر / الجاي) + كروت المشاريع + فتح مشروع جديد */
export default function Home({ rows, work, people, me, all, scope }: { rows: PRow[]; work: Work; people: Person[]; me: string; all: boolean; scope: string }) {
  const { act, Toast } = useAct();
  const [open, setOpen] = useState(false);
  const [wf, setWf] = useState<"now" | "late" | "all">("now");
  const [st, setSt] = useState("active");
  const [q, setQ] = useState("");
  const color = new Map(rows.map((r) => [r.id, r.color]));
  const pname = new Map(people.map((p) => [p.id, p.name]));
  type W = { key: string; kind: "d" | "t" | "e"; id: number; project_id: number; project: string; title: string; due: string | null; status?: string; note?: string | null };
  const items: W[] = [
    ...work.deliverables.map((d) => ({ key: `d${d.id}`, kind: "d" as const, id: d.id, project_id: d.project_id, project: d.project, title: d.title, due: d.due, status: d.status, note: d.last_reply })),
    ...work.tasks.map((t) => ({ key: `t${t.id}`, kind: "t" as const, id: t.id, project_id: t.project_id, project: t.project, title: t.title, due: t.due, note: t.deliverable })),
    ...work.events.map((e) => ({ key: `e${e.id}`, kind: "e" as const, id: e.id, project_id: e.project_id, project: e.project, title: e.title, due: e.starts.slice(0, 10), note: e.place })),
  ].sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const t = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  const week = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
  const late = items.filter((i) => i.kind !== "e" && isLate(i.due));
  const now = items.filter((i) => !isLate(i.due) && i.due && i.due <= week);
  const shown = wf === "late" ? late : wf === "now" ? now : items;
  const toReview = rows.filter((r) => r.my_role === "manager").reduce((s, r) => s + r.d_waiting, 0);
  const P = rows.filter((r) => (st === "any" || r.status === st) && (!q || r.name.includes(q) || r.dept.includes(q)));
  const cnt = (s: string) => rows.filter((r) => s === "any" || r.status === s).length;

  return (
    <div className="pm">
      <div className="hd">
        <div><h1>المشاريع</h1><div className="sub">كل ما هو مطلوب منك وكل مشروع أنت فيه</div></div>
        <button className="b y" onClick={() => setOpen(true)}>＋ مشروع جديد</button>
      </div>

      <div className="box">
        <h3>
          <span>شغلي</span>
          <span className="row">
            <Link className="b sm" href="/projects/calendar">📅 التقويم</Link>
            <Link className="b sm" href="/projects/people">👥 الناس</Link>
          </span>
        </h3>
        <div className="chips">
          <button className={`chip${wf === "now" ? " on" : ""}`} onClick={() => setWf("now")}>هذا الأسبوع <span className="n">{now.length}</span></button>
          <button className={`chip${wf === "late" ? " on" : ""}`} onClick={() => setWf("late")} style={late.length && wf !== "late" ? { color: "var(--bad)", borderColor: "var(--bad)" } : undefined}>متأخر <span className="n">{late.length}</span></button>
          <button className={`chip${wf === "all" ? " on" : ""}`} onClick={() => setWf("all")}>الكل <span className="n">{items.length}</span></button>
          {toReview > 0 && <span className="chip" style={{ cursor: "default", color: "#b45309", borderColor: "#d97706" }}>📥 {toReview} تسليم في انتظار مراجعتك</span>}
        </div>
        {shown.map((i) => (
          <div key={i.key} className="it" style={{ ["--c" as string]: color.get(i.project_id) }}>
            {i.kind === "t" ? (
              <button className="ck" title="منتهية" onClick={() => act("task_done", { p_id: i.id, p_done: true }, "تم ✓")}>✓</button>
            ) : <span style={{ width: 26, textAlign: "center", fontSize: 18 }}>{i.kind === "d" ? "🎯" : "📅"}</span>}
            <Link className="sp" href={`/projects/${i.project_id}${i.kind === "d" ? `?item=${i.id}` : i.kind === "e" ? "?tab=plan" : ""}`}>
              <div className="tt">{i.title}</div>
              <div className="row" style={{ marginTop: 3 }}>
                <span className="dot" /><span className="sub">{i.project}</span>
                {i.status && <span className={`tag ${STATUS[i.status][1]}`}>{STATUS[i.status][0]}</span>}
                {i.kind === "d" && i.note && <span className="tag bad">ملاحظة: {i.note}</span>}
              </div>
            </Link>
            {i.due && <span className={`tag${isLate(i.due) && i.kind !== "e" ? " bad" : i.due === t ? " warn" : ""}`}>{i.kind === "e" ? new Date(work.events.find((e) => e.id === i.id)!.starts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "short", hour: "numeric", minute: "2-digit" }) : dd(i.due)}</span>}
          </div>
        ))}
        {!shown.length && <div className="empty">{wf === "late" ? "لا يوجد شيء متأخر عليك 👌" : items.length ? "لا يوجد شيء هذا الأسبوع." : "لا يوجد شيء مطلوب منك الآن."}</div>}
      </div>

      <div className="row" style={{ margin: "18px 0 8px" }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{scope === "all" ? "كل المشاريع" : "مشاريعي"}</h2>
        <span className="sp" />
        {all && <Link className="b sm" href={scope === "all" ? "/projects" : "/projects?f=all"}>{scope === "all" ? "مشاريعي فقط" : "كل المشاريع"}</Link>}
      </div>
      <div className="chips">
        {[["active", "شغالة"], ["paused", "متوقفة"], ["done", "منتهية"], ["any", "الكل"]].map(([k, l]) => (
          <button key={k} className={`chip${st === k ? " on" : ""}`} onClick={() => setSt(k)}>{l} <span className="n">{cnt(k)}</span></button>
        ))}
      </div>
      {rows.length > 6 && <input placeholder="🔍 دوّر على مشروع" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />}
      <div className="grid">
        {P.map((r) => (
          <Link key={r.id} href={`/projects/${r.id}`} className="pc" style={{ ["--c" as string]: r.color }}>
            <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
              <div className="sp">
                <div className="t">{r.name}</div>
                <div className="sub">{[r.dept, r.phase && `📍 ${r.phase}`].filter(Boolean).join(" — ") || "—"}</div>
              </div>
              <div className="ring" style={{ ["--p" as string]: r.progress }}><span>{r.progress}%</span></div>
            </div>
            {r.status === "active" && r.due && (() => {
              const used = timeUsed(r.starts, r.due); const pc = paceOf(r.progress, used); const lf = leftOf(r.due);
              return (
                <div className="tline">
                  <div className="tbar"><i style={{ width: `${r.progress}%` }} />{used != null && <b style={{ insetInlineStart: `${used}%` }} title={`مرّ من الوقت ${used}%`} />}</div>
                  <div className="row" style={{ fontSize: 12 }}>
                    <span className={lf.late ? "bad-t" : "sub"}>{lf.t}</span>
                    {used != null && <span className="sub">· مرّ {used}% من الوقت</span>}
                    <span className="sp" />
                    {pc && <span className={`tag ${pc.k}`}>{pc.t}</span>}
                  </div>
                </div>
              );
            })()}
            <div className="row">
              {r.d_late + r.t_late > 0 && <span className="tag bad">⚠️ {r.d_late + r.t_late} متأخر</span>}
              {r.d_waiting > 0 && <span className="tag warn">📥 {r.d_waiting} في انتظار المراجعة</span>}
              {r.next_ms && <span className={`tag${r.ms_late ? " bad" : ""}`}>◆ {r.next_ms} {dd(r.next_ms_due)}</span>}
              {r.status !== "active" && <span className="tag">{{ paused: "متوقف", done: "انتهى ✓", cancelled: "ملغي" }[r.status]}</span>}
            </div>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <div className="avs">{r.team.slice(0, 5).map((u) => <Av key={u} name={pname.get(u) ?? "؟"} size={28} />)}{r.team.length > 5 && <span className="av" style={{ background: "var(--sunk)", color: "var(--ink)" }}>+{r.team.length - 5}</span>}</div>
              <span className="sp" />
              <span className="sub">{r.d_done}/{r.d_total} مخرج</span>
              {r.due && <span className={`tag${isLate(r.due) && r.status === "active" ? " bad" : ""}`}>🏁 {dd(r.due)}</span>}
            </div>
            <div className="sub" style={{ fontSize: 12 }}>آخر حركة {ago(r.last_at)}</div>
          </Link>
        ))}
      </div>
      {!P.length && (
        <div className="box empty">
          <b>{rows.length ? "لا توجد مشاريع هنا" : "ابدأ أول مشروع"}</b>
          حدد الهدف، أضف الفريق بأدوارهم، وقسّمه إلى مخرجات بمواعيد — والنظام يتابع من سلّم ومن لم يسلّم.
          <div style={{ marginTop: 12 }}><button className="b y" onClick={() => setOpen(true)}>＋ مشروع جديد</button></div>
        </div>
      )}
      <button className="fab" onClick={() => setOpen(true)} aria-label="مشروع جديد">＋</button>
      {open && <NewProject people={people} me={me} onClose={() => setOpen(false)} />}
      <Toast />
    </div>
  );
}
