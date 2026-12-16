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

// كل صنف ليه سعر فرع ومالوش سعر أونلاين في نفس الفرع: ياخد سعر الفرع (في الداتابيز مرة واحدة — مش أول ١٠٠٠ بس)
export async function copyDirectToApp(): Promise<void> {
  { const g = await deny("prices.edit"); if (g) return; }
  const sb = await supabaseServer();
  await sb.rpc("prices_copy_direct_to_app");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/prices");
}

/** سعر موحّد: نفس السعر لكل الفروع النشطة */
export async function savePriceAll(item: number, price: string, channel: "direct" | "app" = "direct"): Promise<Result<{ v: number; warn?: string }>> {
  { const g = await deny("prices.edit"); if (g) return g; }
  const sb = await supabaseServer();
  const v = Number(price);
  if (!Number.isFinite(v) || v < 0) return { ok: false, error: "السعر يجب أن يكون رقماً" };
  const { data: locs } = await sb.from("locations").select("id").eq("active", true).in("type", ["dark", "shop"]);
  const rows = (locs ?? []).map((l) => ({ item_id: item, location_id: l.id, channel, price: v }));
  if (!rows.length) return { ok: false, error: "لا توجد فروع" };
  const { error } = await sb.from("prices").upsert(rows);
  if (error) return { ok: false, error: dbMsg(error.message) };
  const { data: it } = await sb.from("items").select("cost").eq("id", item).maybeSingle();
  const c = Number(it?.cost ?? 0);
  if (c > 0 && v < c) return { ok: true, v, warn: `أقل من التكلفة (${Math.round(c * 100) / 100} ج)` };
  return { ok: true, v };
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
