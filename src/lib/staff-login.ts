import { supabaseAdmin, staffEmail } from "@/lib/supabase/admin";

/** الإيميل الداخلي للحساب من اللي الموظف كتبه: إيميل، أو موبايل، أو اسم المستخدم — نفس الطريقة في الموقع والتطبيق */
export async function resolveLoginEmail(id: string): Promise<string | null> {
  const v = id.trim();
  if (!v) return null;
  if (v.includes("@")) return v;
  if (/^[+\d\s-]+$/.test(v)) return staffEmail(v);
  const admin = supabaseAdmin();
  if (!admin) return null;
  const norm = v.replace(/\s+/g, " ").toLowerCase();
  const { data: rows } = await admin.from("profiles").select("id,login,active").not("login", "is", null).limit(2000);
  const p = (rows ?? []).find((r) => String(r.login).replace(/\s+/g, " ").trim().toLowerCase() === norm);
  if (!p || p.active === false) return null;
  const { data: u } = await admin.auth.admin.getUserById(p.id as string);
  return u.user?.email ?? null;
}
