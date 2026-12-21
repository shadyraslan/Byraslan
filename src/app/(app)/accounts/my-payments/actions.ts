"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { need } from "@/lib/perms";

const P = "/accounts/my-payments";
const msg = (e: { message: string }) => e.message.replace(/^.*?ERROR:\s*/, "");

export async function savePayment(id: number | null, day: string, amount: number, note: string, via: string, photos: string[]) {
  await need("acc.founder");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("founder_pay_save", { p_id: id, p_day: day || null, p_amount: amount, p_note: note, p_via: via, p_photos: photos });
  revalidatePath(P);
  return error ? { error: msg(error) } : { ok: true };
}

export async function cancelPayment(fd: FormData) {
  await need("acc.founder");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("founder_pay_cancel", { p_id: Number(fd.get("id")) });
  revalidatePath(P);
  redirect(`${P}?${error ? "err=" + encodeURIComponent(msg(error)) : "ok=" + encodeURIComponent("اتلغت")}`);
}

export async function postPayment(fd: FormData) {
  await need("acc.post", "acc.close");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("founder_pay_post", { p_id: Number(fd.get("id")), p_debit: String(fd.get("debit") ?? ""), p_credit: String(fd.get("credit") ?? ""), p_loc: String(fd.get("loc") ?? ""), p_memo: String(fd.get("memo") ?? "") });
  revalidatePath(P);
  redirect(`${P}?${error ? "err=" + encodeURIComponent(msg(error)) : "ok=" + encodeURIComponent(`اترحّلت — قيد رقم ${data}`)}`);
}

export async function returnPayment(fd: FormData) {
  await need("acc.post", "acc.close");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("founder_pay_return", { p_id: Number(fd.get("id")), p_note: String(fd.get("note") ?? "") });
  revalidatePath(P);
  redirect(`${P}?${error ? "err=" + encodeURIComponent(msg(error)) : "ok=" + encodeURIComponent("اترجعت بسؤالك")}`);
}
