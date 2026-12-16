import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { resolveLoginEmail } from "@/lib/staff-login";

/** دخول تطبيق الموظفين بنفس بيانات الموقع: اسم المستخدم (أو الموبايل) والرقم السري.
 *  بيرجّع جلسة الدخول بس لو الرقم السري صح — مفيش أي بيانات عن الحساب غير كده. */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
export function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }

export async function POST(req: Request) {
  const bad = NextResponse.json({ error: "اسم المستخدم/الموبايل أو الرقم السري غلط" }, { status: 401, headers: CORS });
  let body: { id?: string; password?: string };
  try { body = await req.json(); } catch { return bad; }
  const id = String(body.id ?? "").slice(0, 120), password = String(body.password ?? "").slice(0, 200);
  if (!id.trim() || !password) return bad;
  const email = await resolveLoginEmail(id);
  if (!email) return bad;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.session) return bad;
  return NextResponse.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }, { headers: CORS });
}
