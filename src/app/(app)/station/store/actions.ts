"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";

const clean = (m?: string) => (m ?? "").replace(/^.*?ERROR:\s*/, "");

export async function putBoxes(sns: number[], to: string): Promise<{ err?: string; moved?: number; skipped?: { sn: number; why: string }[] }> {
  if (!(await getMe())) return { err: "سجّل دخول الأول" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("putaway_boxes", { p_sns: sns, p_to: to });
  if (error) return { err: clean(error.message) };
  revalidatePath("/station/store");
  const r = data as { moved: number; skipped: { sn: number; why: string }[] };
  return { moved: r.moved, skipped: r.skipped };
}

export async function putBulk(a: { section: string; item: number; qty: number; kind: string; to: string; note: string }): Promise<{ err?: string }> {
  if (!(await getMe())) return { err: "سجّل دخول الأول" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("putaway_bulk", { p_section: a.section, p_item: a.item, p_qty: a.qty, p_kind: a.kind, p_to: a.to, p_note: a.note });
  if (error) return { err: clean(error.message) };
  revalidatePath("/station/store");
  return {};
}

export async function putWaste(order: number, step: number, qty: number, to: string): Promise<{ err?: string }> {
  if (!(await getMe())) return { err: "سجّل دخول الأول" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("putaway_waste_receive", { p_order: order, p_step: step, p_qty: qty, p_to: to });
  if (error) return { err: clean(error.message) };
  revalidatePath("/station/store");
  return {};
}
