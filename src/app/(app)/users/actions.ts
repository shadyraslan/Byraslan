"use server";
import { need, getMe } from "@/lib/perms";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const msg = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");

/** المنح والسحب من خلال secure_grant / secure_revoke في الداتابيز:
 *  ممنوع لنفسك، ممنوع للمالك، إدارة المستخدمين للمالك بس، ومفيش صلاحية أو حد أكبر من اللي معاك */
export async function grant(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const amt = String(fd.get("max_amount") || "").trim();
  const { error } = await sb.rpc("secure_grant", {
    p_target: String(fd.get("user_id")),
    p_perm: String(fd.get("perm")),
    p_until: String(fd.get("until") || "").trim() || null,
    p_max_amount: amt ? Number(amt) : null,
  });
  revalidatePath("/users");
  if (error) redirect(`/users?err=${encodeURIComponent(msg(error))}`);
}

export async function revoke(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("secure_revoke", { p_target: String(fd.get("user_id")), p_perm: String(fd.get("perm")) });
  revalidatePath("/users");
  if (error) redirect(`/users?err=${encodeURIComponent(msg(error))}`);
}

/** مجموعة صلاحيات مرة واحدة (زي «الأصناف» كلها): بتتدّي صلاحية صلاحية بنفس قواعد secure_grant،
 *  واللي مايتديش (أكبر من صلاحياتك مثلاً) بيتقال في الآخر */
export async function grantGroup(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const user = String(fd.get("user_id")), grp = String(fd.get("grp"));
  const { data: perms } = await sb.from("permissions").select("id,label").eq("grp", grp);
  const bad: string[] = [];
  for (const p of perms ?? []) {
    const { error } = await sb.rpc("secure_grant", { p_target: user, p_perm: p.id, p_until: null, p_max_amount: null });
    if (error) bad.push(`${p.label}: ${msg(error)}`);
  }
  revalidatePath("/users");
  if (bad.length) redirect(`/users?err=${encodeURIComponent(`تم منح ${(perms?.length ?? 0) - bad.length} من ${perms?.length ?? 0} — ومادّتش: ${bad.join(" · ")}`)}`);
  redirect(`/users?ok=${encodeURIComponent(`تم منح مجموعة «${grp}» كلها (${perms?.length ?? 0} صلاحية)`)}`);
}

export async function revokeGroup(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const user = String(fd.get("user_id")), grp = String(fd.get("grp"));
  const { data: perms } = await sb.from("permissions").select("id").eq("grp", grp);
  const { data: mine } = await sb.from("grants").select("perm").eq("user_id", user);
  const have = new Set((mine ?? []).map((g) => g.perm));
  for (const p of perms ?? []) if (have.has(p.id)) await sb.rpc("secure_revoke", { p_target: user, p_perm: p.id });
  revalidatePath("/users");
  redirect(`/users?ok=${encodeURIComponent(`تم سحب مجموعة «${grp}»`)}`);
}

/** حذف حساب (للمالك): حذف ناعم — يتقفل ويختفي من القايمة، وحركاته القديمة بتفضل */
export async function removeStaff(fd: FormData) {
  const me = await getMe();
  if (!me?.isOwner) redirect(`/users?err=${encodeURIComponent("الحذف للمالك فقط")}`);
  const id = String(fd.get("id"));
  if (id === me!.id) redirect(`/users?err=${encodeURIComponent("لا يمكنك حذف حسابك")}`);
  const admin = supabaseAdmin();
  if (admin) await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  const db = admin ?? (await supabaseServer());
  const { error } = await db.from("profiles").update({ active: false, deleted_at: new Date().toISOString() }).eq("id", id).eq("is_owner", false);
  revalidatePath("/users");
  if (error) redirect(`/users?err=${encodeURIComponent(msg(error))}`);
  redirect(`/users?ok=${encodeURIComponent("تم حذف الحساب")}`);
}

/** كذا صلاحية مرة واحدة (من مربعات الاختيار) — كل واحدة بقواعد secure_grant */
export async function grantMany(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const user = String(fd.get("user_id"));
  const list = fd.getAll("perm").map(String).filter(Boolean);
  if (!list.length) redirect(`/users?err=${encodeURIComponent("علّم على صلاحية واحدة على الأقل")}#u-${user}`);
  const amt = String(fd.get("max_amount") || "").trim();
  const until = String(fd.get("until") || "").trim() || null;
  const { data: labels } = await sb.from("permissions").select("id,label").in("id", list);
  const bad: string[] = [];
  for (const p of list) {
    const { error } = await sb.rpc("secure_grant", { p_target: user, p_perm: p, p_until: until, p_max_amount: amt ? Number(amt) : null });
    if (error) bad.push(`${labels?.find((l) => l.id === p)?.label ?? p}: ${msg(error)}`);
  }
  revalidatePath("/users");
  if (bad.length) redirect(`/users?err=${encodeURIComponent(`تم منح ${list.length - bad.length} من ${list.length} — ومادّتش: ${bad.join(" · ")}`)}#u-${user}`);
  redirect(`/users?ok=${encodeURIComponent(`تم منح ${list.length} صلاحية`)}#u-${user}`);
}

/** رجّع حساب اتحذف (للمالك): يرجع شغال باسمه وصلاحياته القديمة، من غير ما يتعمل من الأول */
export async function restoreStaff(fd: FormData) {
  const me = await getMe();
  if (!me?.isOwner) redirect(`/users?err=${encodeURIComponent("الاسترجاع للمالك فقط")}`);
  const id = String(fd.get("id"));
  const admin = supabaseAdmin();
  if (admin) await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
  const db = admin ?? (await supabaseServer());
  const { error } = await db.from("profiles").update({ active: true, deleted_at: null }).eq("id", id).eq("is_owner", false);
  revalidatePath("/users");
  if (error) redirect(`/users?err=${encodeURIComponent(msg(error))}`);
  redirect(`/users?ok=${encodeURIComponent("الحساب رجع — يقدر يدخل بنفس اسم الدخول، ولو ناسي الرقم السري غيّره له")}#u-${id}`);
}

/** وقّف / رجّع صلاحية واحدة (perm) أو كل صلاحيات الموظف — من غير ما تتسحب */
export async function pauseGrants(fd: FormData) {
  await need("users.manage");
  const sb = await supabaseServer();
  const user = String(fd.get("user_id"));
  const perm = String(fd.get("perm") || "") || null;
  const pause = String(fd.get("pause")) === "1";
  const { error } = await sb.rpc("grant_pause", { p_target: user, p_perm: perm, p_pause: pause });
  revalidatePath("/users");
  if (error) redirect(`/users?err=${encodeURIComponent(msg(error))}#u-${user}`);
  redirect(`/users?ok=${encodeURIComponent(pause ? (perm ? "تم إيقاف الصلاحية" : "تم إيقاف كل صلاحياته") : (perm ? "الصلاحية رجعت" : "صلاحياته رجعت"))}#u-${user}`);
}
