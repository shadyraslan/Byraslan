import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";
import ProjectApp, { type Prj, type Mem, type Del, type Tsk, type Sub, type Msg, type Evt, type Ph, type Ms, type Log } from "./ProjectApp";

/** صفحة المشروع: بتجيب كل بيانات المشروع مرة واحدة والواجهة التفاعلية بتعرضها (لوحة/قايمة، خطة، نقاش، فريق، ملفات، نشاط) */
export default async function Project({ params }: { params: Promise<{ id: string }> }) {
  const { id: sid } = await params;
  const id = Number(sid);
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  const [{ data: p }, { data: role }] = await Promise.all([
    sb.from("projects").select("id,name,goal,dept,status,starts,due,color,created_at").eq("id", id).maybeSingle(),
    sb.rpc("proj_role", { p: id }),
  ]);
  if (!p || !role) redirect("/projects");
  const [m, d, t, e, ph, ms, lg, ppl, msg] = await Promise.all([
    sb.from("project_members").select("user_id,role").eq("project_id", id).is("removed_at", null),
    sb.from("project_deliverables").select("id,phase_id,title,details,assignee,due,status,priority,sort,created_at").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
    sb.from("project_tasks").select("id,deliverable_id,title,assignee,due,done_at").eq("project_id", id).is("removed_at", null).order("done_at", { nullsFirst: true }).order("id"),
    sb.from("project_events").select("id,title,starts,ends,place").eq("project_id", id).is("removed_at", null).order("starts"),
    sb.from("project_phases").select("id,name,starts,due,sort").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
    sb.from("project_milestones").select("id,phase_id,title,due,reached_at,reached_by,note").eq("project_id", id).is("removed_at", null).order("due", { nullsFirst: false }).order("id"),
    sb.from("project_log").select("id,by,text,at").eq("project_id", id).order("at", { ascending: false }).limit(200),
    sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).eq("is_test", false).order("name"),
    sb.from("project_messages").select("id,by,body,files,mentions,at,deliverable_id").eq("project_id", id).order("at", { ascending: false }).limit(400),
  ]);
  const dels = (d.data ?? []) as Del[];
  const { data: subs } = dels.length
    ? await sb.from("project_submissions").select("id,deliverable_id,by,note,files,link,at,decision,reply,decided_by").in("deliverable_id", dels.map((x) => x.id)).order("id")
    : { data: [] };
  // أسماء أي حد ظهر في المشروع حتى لو اتوقف بعد كده
  const people = (ppl.data ?? []) as { id: string; name: string; job: string | null }[];
  const known = new Set(people.map((x) => x.id));
  const extra = [...new Set([...(m.data ?? []).map((x) => x.user_id as string), ...(lg.data ?? []).map((x) => x.by as string)].filter((u) => u && !known.has(u)))];
  if (extra.length) {
    const { data: ex } = await sb.from("profiles").select("id,name,job").in("id", extra);
    people.push(...((ex ?? []) as typeof people));
  }
  return (
    <ProjectApp p={p as Prj} role={role as string} me={me.id} members={(m.data ?? []) as Mem[]} dels={dels} tasks={(t.data ?? []) as Tsk[]}
      subs={(subs ?? []) as Sub[]} msgs={(msg.data ?? []) as Msg[]} evts={(e.data ?? []) as Evt[]} phases={(ph.data ?? []) as Ph[]}
      ms={(ms.data ?? []) as Ms[]} log={(lg.data ?? []) as Log[]} people={people} />
  );
}
