import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Home, { type PRow, type Work } from "./Home";

/** المشاريع: شغلي + كروت المشاريع + فتح مشروع (أي موظف). projects.all يشوف كل المشاريع. */
export default async function Projects({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const all = me.isOwner || canSee(me, "projects.all");
  const scope = all && sp.f === "all" ? "all" : "mine";
  const sb = await supabaseServer();
  const [{ data: list }, { data: work }, { data: staff }] = await Promise.all([
    sb.rpc("projects_list", { p_all: scope === "all" }),
    sb.rpc("my_work"),
    sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).eq("is_test", false).order("name"),
  ]);
  const ids = ((list ?? []) as { id: number }[]).map((r) => r.id);
  const [{ data: cols }, { data: mems }] = ids.length
    ? await Promise.all([
        sb.from("projects").select("id,color").in("id", ids),
        sb.from("project_members").select("project_id,user_id,role").in("project_id", ids).is("removed_at", null),
      ])
    : [{ data: [] }, { data: [] }];
  const cmap = new Map((cols ?? []).map((c) => [c.id as number, c.color as string]));
  const rows = ((list ?? []) as Omit<PRow, "color" | "team">[]).map((r) => ({
    ...r, color: cmap.get(r.id) ?? "#f5c800",
    team: (mems ?? []).filter((m) => m.project_id === r.id).sort((a, b) => (a.role === "manager" ? -1 : 0) - (b.role === "manager" ? -1 : 0)).map((m) => m.user_id as string),
  }));
  return <Home rows={rows} work={(work ?? { deliverables: [], tasks: [], events: [], projects: [] }) as Work} people={staff ?? []} me={me.id} all={all} scope={scope} />;
}
