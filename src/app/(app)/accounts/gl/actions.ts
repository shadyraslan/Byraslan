"use server";
import { deny } from "@/lib/perms";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { dbMsg } from "@/lib/scan";

type R = { ok: true; id?: number } | { ok: false; error: string };

/** قيد يدوي: رصيد افتتاحي، إهلاك، تسوية — لازم يتوازن */
export async function postManual(day: string, memo: string, lines: { account: string; debit: number; credit: number; note?: string }[], loc: string | null): Promise<R> {
  { const g = await deny("acc.close", "acc.post"); if (g) return g; }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("gl_post_manual", { p_day: day, p_memo: memo, p_lines: lines, p_loc: loc || null });
  if (error) return { ok: false, error: dbMsg(error.message) };
  revalidatePath("/accounts/gl");
  return { ok: true, id: Number(data) };
}

export async function reverseEntry(fd: FormData) {
  if (await deny("acc.close")) return;
  const sb = await supabaseServer();
  await sb.rpc("gl_reverse", { p_entry: Number(fd.get("id")) });
  revalidatePath("/accounts/gl");
}

export async function closeMonth(fd: FormData) {
  if (await deny("acc.close")) return;
  const sb = await supabaseServer();
  await sb.rpc("gl_close_month", { p_month: `${fd.get("m")}-01`, p_close: fd.get("close") === "1" });
  revalidatePath("/accounts/gl");
}

export async function rebuild(fd: FormData) {
  if (await deny("acc.view")) return;
  const sb = await supabaseServer();
  await sb.rpc("gl_rebuild", { p_from: String(fd.get("from") || "") || null, p_to: String(fd.get("to") || "") || null });
  revalidatePath("/accounts/gl");
}
