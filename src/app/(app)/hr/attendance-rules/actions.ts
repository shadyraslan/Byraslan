"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const P = "/hr/attendance-rules";
const msg = (e: { message: string }) => e.message.replace(/^.*?ERROR:\s*/, "");
/** «31.2346, 29.9590» أو لينك جوجل مابس الطويل (فيه @lat,lng) */
const geo = (raw: string) => { const m = raw.trim().match(/(-?\d{1,2}\.\d+)\s*[,،\s]\s*(-?\d{1,3}\.\d+)/); return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null; };

export async function saveRule(fd: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("att_rule_save", {
    p_user: String(fd.get("user")),
    p_hours_mode: String(fd.get("hours_mode") ?? "fixed"),
    p_flex_hours: Number(fd.get("flex_hours") || 0) || null,
    p_place_mode: String(fd.get("place_mode") ?? "branch"),
    p_places: fd.getAll("places").map(String),
    p_home_ok: false, p_home_lat: null, p_home_lng: null, p_home_radius: 150, p_home_days: [],
  });
  if (error) redirect(`${P}?err=${encodeURIComponent(msg(error))}`);
  revalidatePath(P);
  redirect(`${P}?ok=${encodeURIComponent(`اتحفظ — ${fd.get("name")}`)}#u-${fd.get("user")}`);
}

/** مكان مضاف للموظف (البيت، بيت العيلة…) — شؤون العاملين أو المالك بس */
export async function addPlace(fd: FormData) {
  const sb = await supabaseServer();
  const g = geo(String(fd.get("geo") ?? ""));
  if (!g) redirect(`${P}?err=${encodeURIComponent("المكان مش مفهوم — الصق الإحداثيات (مثلاً 31.2346, 29.9590) أو لينك جوجل مابس الطويل")}#u-${fd.get("user")}`);
  const { error } = await sb.rpc("att_place_add", { p_user: String(fd.get("user")), p_name: String(fd.get("pname") ?? ""), p_lat: g.lat, p_lng: g.lng, p_radius: Number(fd.get("radius") || 150) });
  if (error) redirect(`${P}?err=${encodeURIComponent(msg(error))}#u-${fd.get("user")}`);
  revalidatePath(P);
  redirect(`${P}?ok=${encodeURIComponent(`اتضاف «${fd.get("pname")}» لـ ${fd.get("name")}`)}#u-${fd.get("user")}`);
}
export async function removePlace(fd: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("att_place_remove", { p_id: Number(fd.get("id")) });
  if (error) redirect(`${P}?err=${encodeURIComponent(msg(error))}`);
  revalidatePath(P);
  redirect(`${P}?ok=${encodeURIComponent("اتشال المكان")}#u-${fd.get("user")}`);
}
export async function saveAuto(fd: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("att_auto_set", { p_on: fd.get("on") === "1", p_break_min: Number(fd.get("break_min") || 60) });
  if (error) redirect(`${P}?err=${encodeURIComponent(msg(error))}`);
  revalidatePath(P);
  redirect(`${P}?ok=${encodeURIComponent("اتحفظ إعداد الانصراف الأوتوماتيك")}`);
}

export async function saveLoc(fd: FormData) {
  const sb = await supabaseServer();
  const raw = String(fd.get("geo") ?? "").trim();
  const g = raw ? geo(raw) : null;
  if (raw && !g) redirect(`${P}?err=${encodeURIComponent("المكان مش مفهوم — الصق الإحداثيات (مثلاً 31.2346, 29.9590) أو لينك جوجل مابس الطويل")}`);
  const { error } = await sb.rpc("att_loc_set", { p_loc: String(fd.get("id")), p_lat: g?.lat ?? null, p_lng: g?.lng ?? null, p_radius: Number(fd.get("radius") || 150) });
  if (error) redirect(`${P}?err=${encodeURIComponent(msg(error))}`);
  revalidatePath(P); revalidatePath("/locations");
  redirect(`${P}?ok=${encodeURIComponent(`اتحفظ مكان ${fd.get("name")}`)}`);
}
