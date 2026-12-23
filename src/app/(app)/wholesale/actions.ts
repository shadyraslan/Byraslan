"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";

const ALLOWED = new Set(["wh_customer_save", "wh_order_save", "wh_order_cancel", "wh_order_deliver", "wh_pay", "wh_pay_reverse", "wh_statement"]);
/** حركات الجملة — التحقق كله في الدوال (wh_ok) */
export async function wh(fn: string, args: Record<string, unknown>): Promise<{ err?: string; data?: unknown }> {
  if (!ALLOWED.has(fn)) return { err: "حركة غير معروفة" };
  if (!(await getMe())) return { err: "سجّل دخول الأول" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc(fn, args);
  if (error) return { err: (error.message ?? "").replace(/^.*?ERROR:\s*/, "") };
  revalidatePath("/wholesale");
  revalidatePath("/production/plan");
  return { data };
}
