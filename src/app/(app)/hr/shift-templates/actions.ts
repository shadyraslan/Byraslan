"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const P = "/hr/shift-templates";
const S = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
async function done(error: { message: string } | null, ok: string): Promise<never> {
  revalidatePath(P);
  redirect(`${P}?${error ? "err=" + encodeURIComponent(error.message.replace(/^.*?ERROR:\s*/, "")) : "ok=" + encodeURIComponent(ok)}`);
}

export async function saveTemplate(fd: FormData) {
  const sb = await supabaseServer();
  const kind = S(fd, "kind") || "fixed";
  const { error } = await sb.rpc("shift_template_save", {
    p_id: S(fd, "id") ? Number(S(fd, "id")) : null, p_name: S(fd, "name"), p_kind: kind,
    p_start: kind === "fixed" ? S(fd, "start") || null : null, p_end: kind === "fixed" ? S(fd, "end") || null : null,
    p_flex: kind === "flex" ? Number(S(fd, "flex") || 0) : null, p_active: S(fd, "active") !== "0",
  });
  await done(error, "اتحفظت الوردية — واللي عليها اتظبطوا");
}
export async function assignTemplate(fd: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("shift_template_assign", { p_user: S(fd, "user"), p_template: S(fd, "template") ? Number(S(fd, "template")) : null });
  await done(error, `اتحددت وردية ${S(fd, "name")}`);
}
export async function confirmMonth() {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("shift_month_confirm");
  await done(error, "اتأكدت ورديات الشهر ✓");
}
export async function decideChange(fd: FormData) {
  const sb = await supabaseServer();
  const ok = S(fd, "ok") === "1";
  const { error } = await sb.rpc("shift_change_decide", { p_id: Number(S(fd, "id")), p_ok: ok, p_note: S(fd, "note") });
  await done(error, ok ? "اتوافق على تغيير الوردية" : "اترفض الطلب");
}
