"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const S = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveRestDays(fd: FormData) {
  const sb = await supabaseServer();
  const m = S(fd, "m");
  const days = fd.getAll("d").map(String).filter(Boolean);
  const { data, error } = await sb.rpc("flex_rest_set", { p_user: S(fd, "user"), p_month: m, p_days: days });
  const r = data as { rest: string[]; extra: string[]; annual_left: number } | null;
  const P = `/hr/rest-days?m=${m}`;
  revalidatePath("/hr/rest-days");
  redirect(`${P}&${error ? "err=" + encodeURIComponent(error.message.replace(/^.*?ERROR:\s*/, "")) : "ok=" + encodeURIComponent(r ? `اتحفظ: ${r.rest.length} يوم راحة${r.extra.length ? ` + ${r.extra.length} زيادة اتخصموا من السنوي (فاضله ${r.annual_left} يوم)` : ""} — ووصله إشعار` : "اتحفظ")}`);
}
