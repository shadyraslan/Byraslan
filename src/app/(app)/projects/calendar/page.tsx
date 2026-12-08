import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";
import { today } from "../ui";

type It = { day: string; kind: "d" | "t" | "e" | "m"; title: string; project: number; pname: string; who: string | null; time?: string; done?: boolean; late?: boolean };

/** تقويم المشاريع: مواعيد التسليم (مخرجات ومهام) والاجتماعات — بتاعي أو كل اللي أشوفه */
export default async function ProjectsCalendar({ searchParams }: { searchParams: Promise<{ m?: string; f?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const t0 = today();
  const m = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : t0.slice(0, 7);
  const f = sp.f === "all" ? "all" : "mine";
  const [y, mo] = m.split("-").map(Number);
  const first = `${m}-01`;
  const next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 10);
  const prevM = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
  const nextM = next.slice(0, 7);
  const sb = await supabaseServer();
  const [{ data: prj }, { data: dels }, { data: tsks }, { data: evts }, { data: ppl }] = await Promise.all([
    sb.from("projects").select("id,name,status"),
    sb.from("project_deliverables").select("id,project_id,title,assignee,due,status").is("removed_at", null).gte("due", first).lt("due", next),
    sb.from("project_tasks").select("id,project_id,title,assignee,due,done_at").is("removed_at", null).gte("due", first).lt("due", next),
    sb.from("project_events").select("id,project_id,title,starts").is("removed_at", null).gte("starts", `${first}T00:00:00+02:00`).lt("starts", `${next}T00:00:00+02:00`),
    sb.from("profiles").select("id,name"),
  ]);
  const { data: mss } = await sb.from("project_milestones").select("id,project_id,title,due,reached_at").is("removed_at", null).gte("due", first).lt("due", next);
  const pn = new Map((prj ?? []).map((p) => [p.id as number, p.name as string]));
  const nm = new Map((ppl ?? []).map((p) => [p.id as string, p.name as string]));
  const mineOk = (u: string | null) => f === "all" || u === me.id;
  const items: It[] = [
    ...(dels ?? []).filter((d) => mineOk(d.assignee)).map((d) => ({ day: d.due as string, kind: "d" as const, title: d.title, project: d.project_id, pname: pn.get(d.project_id) ?? "", who: d.assignee, done: d.status === "accepted", late: d.status !== "accepted" && d.status !== "submitted" && d.due < t0 })),
    ...(tsks ?? []).filter((t) => mineOk(t.assignee)).map((t) => ({ day: t.due as string, kind: "t" as const, title: t.title, project: t.project_id, pname: pn.get(t.project_id) ?? "", who: t.assignee, done: !!t.done_at, late: !t.done_at && t.due < t0 })),
    ...(mss ?? []).map((x) => ({ day: x.due as string, kind: "m" as const, title: x.title, project: x.project_id, pname: pn.get(x.project_id) ?? "", who: null, done: !!x.reached_at, late: !x.reached_at && x.due < t0 })),
    ...(evts ?? []).map((e) => {
      const local = new Date(new Date(e.starts).getTime() + 2 * 3600e3).toISOString();
      return { day: local.slice(0, 10), kind: "e" as const, title: e.title, project: e.project_id, pname: pn.get(e.project_id) ?? "", who: null, time: local.slice(11, 16) };
    }),
  ];
  const byDay = new Map<string, It[]>();
  for (const it of items) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);
  // الأسبوع بيبدأ السبت
  const startDow = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 1) % 7;
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(startDow).fill(null), ...Array.from({ length: days }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const ic = { d: "🎯", t: "📝", e: "📅", m: "◆" };
  const monthName = new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });
  return (
    <>
      <div className="top"><h1>تقويم المشاريع</h1>
        <span className="row" style={{ gap: 6 }}>
          <Link className={f === "mine" ? "btn pri" : "btn"} href={`/projects/calendar?m=${m}&f=mine`}>بتاعي</Link>
          <Link className={f === "all" ? "btn pri" : "btn"} href={`/projects/calendar?m=${m}&f=all`}>كل اللي أشوفه</Link>
          <Link className="btn" href="/projects">← المشاريع</Link>
        </span>
      </div>
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Link className="btn" href={`/projects/calendar?m=${prevM}&f=${f}`}>→ اللي قبله</Link>
          <h2 style={{ margin: 0 }}>{monthName}</h2>
          <Link className="btn" href={`/projects/calendar?m=${nextM}&f=${f}`}>اللي بعده ←</Link>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4 }}>
          {["سبت", "حد", "اتنين", "تلات", "أربع", "خميس", "جمعة"].map((d) => <div key={d} className="muted" style={{ textAlign: "center", fontSize: 12 }}>{d}</div>)}
          {cells.map((c, i) => (
            <div key={i} style={{ minHeight: 92, border: "1px solid var(--line)", borderRadius: 10, padding: 4, background: c === t0 ? "color-mix(in srgb, var(--good) 10%, var(--panel))" : c ? "var(--panel)" : "transparent", overflow: "hidden" }}>
              {c && <div style={{ fontSize: 12, fontWeight: 700 }}>{Number(c.slice(8))}</div>}
              {c && (byDay.get(c) ?? []).map((it, k) => (
                <Link key={k} href={`/projects/${it.project}?tab=${it.kind === "e" ? "cal" : "work"}`} title={`${it.pname}${it.who ? ` — ${nm.get(it.who) ?? ""}` : ""}`}
                  style={{ display: "block", fontSize: 11.5, lineHeight: 1.35, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: it.done ? "line-through" : "none", color: it.late ? "var(--bad)" : it.done ? "var(--muted)" : "inherit" }}>
                  {ic[it.kind]} {it.time ? `${it.time} ` : ""}{it.title}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="note">🎯 مخرج لازم يتسلّم — 📝 مهمة — 📅 اجتماع أو ميعاد — ◆ مَعلَم. الأحمر = متأخر، والمشطوب = خلص.</div>
      </div>
    </>
  );
}
