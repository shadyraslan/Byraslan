"use server";
import { supabaseServer } from "@/lib/supabase/server";
import { resolveLoginEmail } from "@/lib/staff-login";

/** الدخول: بالإيميل، أو بالموبايل، أو باسم المستخدم (اسم الموظف) — الاسم بيتحوّل لحسابه هنا على السيرفر من غير ما نكشف أي بيانات */
export async function signIn(id: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const bad = { ok: false as const, error: "اسم المستخدم/الموبايل أو الرقم السري غلط" };
  const v = id.trim();
  if (!v || !password) return bad;
  const email = await resolveLoginEmail(v);
  if (!email) return bad;
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return error ? bad : { ok: true };
}
