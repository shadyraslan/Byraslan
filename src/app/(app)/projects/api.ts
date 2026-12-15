"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";

/** حركات المشاريع من الواجهة التفاعلية: بترجع {err} أو {data} من غير ما تحوّل الصفحة. كل التحقق في الدوال نفسها (proj_mgr / proj_member). */
const ALLOWED = new Set([
  "project_create_full", "project_save", "project_style", "project_member_set",
  "deliverable_save", "deliverable_remove", "deliverable_start", "deliverable_submit", "deliverable_decide", "deliverable_priority",
  "task_save", "task_done", "task_remove", "project_post", "project_event_save",
  "phase_save", "milestone_save", "milestone_reach",
]);

export async function pm(fn: string, args: Record<string, unknown>): Promise<{ err?: string; data?: unknown }> {
  if (!ALLOWED.has(fn)) return { err: "حركة غير معروفة" };
  const me = await getMe();
  if (!me) return { err: "سجّل دخول الأول" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc(fn, args);
  if (error) return { err: (error.message ?? "").replace(/^.*?ERROR:\s*/, "") };
  revalidatePath("/projects", "layout");
  return { data };
}
