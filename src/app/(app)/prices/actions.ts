"use server";
import { deny } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";
import { dbMsg, type Result } from "@/lib/scan";

export async function savePrice(item: number, loc: string, price: string, channel: "direct" | "app" = "direct"): Promise<Result<{ v: number | null; warn?: string }>> {
  { const g = await deny("prices.edit"); if (g) return g; }
  const sb = await supabaseServer();
  const v = price.trim() === "" ? null : Number(price);
  if (v !== null && (!Number.isFinite(v) || v < 0)) return { ok: false, error: "السعر لازم رقم" };
  if (v === null) return { ok: true, v: null };
  const { error } = await sb.from("prices").upsert({ item_id: item, location_id: loc, channel, price: v });
  if (error) return { ok: false, error: dbMsg(error.message) };
  // تنبيه: السعر أقل من تكلفة الصنف (بيتحفظ عادي، والمحاسبين بيوصلهم إشعار)
  const { data: it } = await sb.from("items").select("cost").eq("id", item).maybeSingle();
  const c = Number(it?.cost ?? 0);
  if (c > 0 && v < c) return { ok: true, v, warn: `أقل من التكلفة (${Math.round(c * 100) / 100} ج)` };
  return { ok: true, v };
}

// كل صنف ليه سعر فرع ومالوش سعر أونلاين في نفس الفرع: ياخد سعر الفرع (عشان يظهر في التطبيق والحجوزات)
export async function copyDirectToApp(): Promise<void> {
  { const g = await deny("prices.edit"); if (g) return; }
  const sb = await supabaseServer();
  const [{ data: d }, { data: a }] = await Promise.all([
    sb.from("prices").select("item_id,location_id,price").eq("channel", "direct"),
    sb.from("prices").select("item_id,location_id").eq("channel", "app"),
  ]);
  const has = new Set((a ?? []).map((x) => `${x.item_id}|${x.location_id}`));
  const rows = (d ?? []).filter((x) => !has.has(`${x.item_id}|${x.location_id}`)).map((x) => ({ item_id: x.item_id, location_id: x.location_id, channel: "app", price: x.price }));
  if (rows.length) await sb.from("prices").upsert(rows);
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/prices");
}

/** اقتراح سعر جديد من الاستلام (لما «طبّق لوحده» مقفول في الإعدادات) */
export async function decidePriceChange(fd: FormData): Promise<void> {
  { const g = await deny("prices.edit"); if (g) return; }
  const sb = await supabaseServer();
  const price = String(fd.get("price") || "").trim();
  await sb.rpc("decide_price_change", { p_id: Number(fd.get("id")), p_ok: fd.get("ok") === "1", p_price: price ? Number(price) : null });
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/prices/changes");
}
