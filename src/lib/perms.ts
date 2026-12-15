import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";

export type Me = { id: string; name: string; isOwner: boolean; perms: Set<string>; home: string | null; mustChange?: boolean;
  /** فرعه لو مقصور عليه في صفحات التشغيل (0088)، وإلا null */
  scope?: string | null;
  /** صلاحيات بيقدر «يشوف» صفحاتها بس (عنده «عرض بس» لمجموعتها) — للعرض مش للتعديل */
  see: Set<string> };

/** المستخدم الحالي وصلاحياته (المالك عنده كل حاجة).
 *  متخزّن مرة واحدة لكل طلب (cache) والبروفايل والصلاحيات بيتجابوا مع بعض — من مراجعة فرع emam (BUG-018).
 *  المالك عمره ما يتقفل حتى لو حد علّمه موقوف (BUG-003). */
export const getMe = cache(async (): Promise<Me | null> => {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;
  const [{ data: prof }, { data: grants }, { data: allPerms }] = await Promise.all([
    sb.from("profiles").select("name,is_owner,active,home_loc,must_change,work_place").eq("id", user.id).maybeSingle(),
    sb.from("grants").select("perm,until,paused").eq("user_id", user.id),
    sb.from("permissions").select("id,grp"),
  ]);
  if (prof && prof.active === false && !prof.is_owner) return null;
  const today = new Date().toISOString().slice(0, 10);
  const perms = new Set<string>((grants ?? []).filter((g) => !g.paused && (!g.until || g.until >= today)).map((g) => g.perm as string));
  // «عرض بس» (view.<مجموعة>): يشوف كل صفحات المجموعة، والتعديل بيفضل بالصلاحية نفسها
  const viewGrps = new Set((allPerms ?? []).filter((p) => p.id.startsWith("view.") && perms.has(p.id)).map((p) => p.grp as string));
  const see = new Set<string>((allPerms ?? []).filter((p) => viewGrps.has(p.grp as string)).map((p) => p.id as string));
  const home = (prof?.home_loc as string | null) ?? null;
  // مقصور على فرعه في صفحات التشغيل (0088): مكان شغله فرع/المصنع، مش المالك، وماعندوش «كل الفروع»
  const scope = home && (prof?.work_place ?? "branch") === "branch" && !prof?.is_owner && !perms.has("loc.all") ? home : null;
  return { id: user.id, name: prof?.name ?? user.email ?? "", isOwner: !!prof?.is_owner, perms, home, scope, mustChange: !!prof?.must_change, see };
});

/** يقدر يعمل الحركة (تعديل) — دي اللي بتتفحص في كل حركة وزرار */
export const can = (me: Me | null, perm: string) => !!me && (me.isOwner || me.perms.has(perm));
/** يقدر يفتح الصفحة: معاه الصلاحية، أو «عرض بس» لمجموعتها. للعرض بس — عمرها ما تتستخدم لحركة */
export const canSee = (me: Me | null, perm: string) => can(me, perm) || (!!me && me.see.has(perm));

/** حماية على السيرفر لكل حركة: لازم يكون موظف داخل، ومعاه صلاحية من اللي مكتوبة (فاضي = أي موظف). قاعدة البيانات بتتأكد تاني. */
export async function need(...perms: string[]): Promise<Me> {
  const me = await getMe();
  if (!me) throw new Error("سجّل دخول الأول");
  if (perms.length && !perms.some((p) => can(me, p))) throw new Error("ليست لديك صلاحية لهذه الحركة");
  return me;
}
/** نفس need بس بيرجّع رسالة بدل ما يوقف الصفحة — للحركات اللي بترجّع Result */
export async function deny(...perms: string[]): Promise<{ ok: false; error: string } | null> {
  try { await need(...perms); return null; } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** قايمة الفروع في صفحات التشغيل: الموظف المقصور على فرعه يشوف فرعه (ومخازنه) بس */
export function scopeLocs<Q extends { or: (f: string) => Q }>(q: Q, me: Me | null): Q {
  return me?.scope ? q.or(`id.eq.${me.scope},parent.eq.${me.scope}`) : q;
}
