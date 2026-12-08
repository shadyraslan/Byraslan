"use server";
import { need } from "@/lib/perms";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const msg = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");
const S = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const N = (fd: FormData, k: string) => (S(fd, k) ? Number(S(fd, k)) : null);
const L = (fd: FormData, k: string) => S(fd, k).split("\n").map((x) => x.trim()).filter(Boolean);
async function done(back: string, error: { message?: string } | null, ok: string): Promise<never> {
  revalidatePath(back.split("?")[0]);
  revalidatePath("/projects");
  const sep = back.includes("?") ? "&" : "?";
  redirect(error ? `${back}${sep}err=${encodeURIComponent(msg(error))}` : `${back}${sep}ok=${encodeURIComponent(ok)}`);
}
const back = (fd: FormData, id: number | null) => `/projects/${id}${S(fd, "tab") ? `?tab=${S(fd, "tab")}` : ""}`;
/** وقت من الفورم (تاريخ + ساعة بتوقيت القاهرة) → ISO */
const cairo = (d: string, t: string) => (d ? `${d}T${t || "10:00"}:00+02:00` : null);

export async function saveProject(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const id = N(fd, "id");
  const { data, error } = await sb.rpc("project_save", {
    p_id: id, p_name: S(fd, "name"), p_goal: S(fd, "goal"), p_dept: S(fd, "dept"),
    p_starts: S(fd, "starts") || null, p_due: S(fd, "due") || null, p_status: S(fd, "status") || null,
  });
  if (error) await done(id ? back(fd, id) : "/projects", error, "");
  await done(id ? back(fd, id) : `/projects/${data}?tab=team`, null, id ? "اتحفظ المشروع" : "اتفتح المشروع — ضيف الفريق وبعدين المخرجات");
}

export async function setMember(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const { error } = await sb.rpc("project_member_set", { p_project: p, p_user: S(fd, "user"), p_role: S(fd, "role") });
  await done(back(fd, p), error, S(fd, "role") ? "اتحفظ الفريق" : "اتشال من الفريق");
}

export async function saveDeliverable(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const { error } = await sb.rpc("deliverable_save", {
    p_id: N(fd, "id"), p_project: p, p_title: S(fd, "title"), p_details: S(fd, "details"),
    p_assignee: S(fd, "assignee") || null, p_due: S(fd, "due") || null, p_sort: null, p_phase: N(fd, "phase"),
  });
  await done(back(fd, p), error, "اتحفظ المخرج — والمسؤول وصله إشعار");
}

export async function removeDeliverable(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("deliverable_remove", { p_id: N(fd, "id") });
  await done(back(fd, N(fd, "project")), error, "اتشال المخرج");
}

export async function startDeliverable(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("deliverable_start", { p_id: N(fd, "id") });
  await done(S(fd, "back") || back(fd, N(fd, "project")), error, "تمام — المدير شايف إنك بدأت");
}

export async function submitDeliverable(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("deliverable_submit", { p_id: N(fd, "id"), p_note: S(fd, "note"), p_files: L(fd, "files"), p_link: S(fd, "link") });
  await done(S(fd, "back") || back(fd, N(fd, "project")), error, "اتسلّم — مدير المشروع وصله إشعار يراجعه");
}

export async function decideSubmission(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("deliverable_decide", { p_sub: N(fd, "sub"), p_accept: S(fd, "d") === "ok", p_reply: S(fd, "reply") });
  await done(back(fd, N(fd, "project")), error, S(fd, "d") === "ok" ? "اتقبل ✅" : "رجع للمسؤول بملاحظتك");
}

export async function saveTask(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const { error } = await sb.rpc("task_save", {
    p_id: N(fd, "id"), p_project: p, p_deliverable: N(fd, "deliverable"), p_title: S(fd, "title"),
    p_assignee: S(fd, "assignee") || null, p_due: S(fd, "due") || null,
  });
  await done(back(fd, p), error, "اتحفظت المهمة");
}

export async function doneTask(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("task_done", { p_id: N(fd, "id"), p_done: S(fd, "done") === "1" });
  await done(S(fd, "back") || back(fd, N(fd, "project")), error, S(fd, "done") === "1" ? "خلصت ✓" : "رجعت مفتوحة");
}

export async function removeTask(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const { error } = await sb.rpc("task_remove", { p_id: N(fd, "id") });
  await done(back(fd, N(fd, "project")), error, "اتشالت المهمة");
}

export async function postMessage(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const { error } = await sb.rpc("project_post", {
    p_project: p, p_body: S(fd, "body"), p_files: L(fd, "files"), p_mentions: fd.getAll("mention").map(String).filter(Boolean),
    p_deliverable: N(fd, "deliverable"), p_task: null,
  });
  await done(back(fd, p), error, "اتبعتت");
}

export async function saveEvent(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const { error } = await sb.rpc("project_event_save", {
    p_id: N(fd, "id"), p_project: p, p_title: S(fd, "title"), p_starts: cairo(S(fd, "day"), S(fd, "from")),
    p_ends: S(fd, "to") ? cairo(S(fd, "day"), S(fd, "to")) : null, p_place: S(fd, "place"), p_remove: S(fd, "remove") === "1",
  });
  await done(back(fd, p), error, S(fd, "remove") === "1" ? "اتلغى الميعاد" : "اتحدد الميعاد — الفريق وصله إشعار");
}

export async function savePhase(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const rm = S(fd, "remove") === "1";
  const { error } = await sb.rpc("phase_save", {
    p_id: N(fd, "id"), p_project: p, p_name: S(fd, "name"), p_starts: S(fd, "starts") || null, p_due: S(fd, "due") || null,
    p_sort: N(fd, "sort"), p_remove: rm,
  });
  await done(back(fd, p), error, rm ? "اتشالت المرحلة (مخرجاتها فضلت من غير مرحلة)" : "اتحفظت المرحلة");
}

export async function saveMilestone(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const p = N(fd, "project");
  const rm = S(fd, "remove") === "1";
  const { error } = await sb.rpc("milestone_save", {
    p_id: N(fd, "id"), p_project: p, p_phase: N(fd, "phase"), p_title: S(fd, "title"), p_due: S(fd, "due") || null, p_remove: rm,
  });
  await done(back(fd, p), error, rm ? "اتشال المَعلَم" : "اتحفظ المَعلَم");
}

export async function reachMilestone(fd: FormData) {
  await need();
  const sb = await supabaseServer();
  const yes = S(fd, "reached") === "1";
  const { error } = await sb.rpc("milestone_reach", { p_id: N(fd, "id"), p_reached: yes, p_note: S(fd, "note") });
  await done(back(fd, N(fd, "project")), error, yes ? "🏁 اتحقق — الفريق وصله إشعار" : "رجع مش متحقق");
}
