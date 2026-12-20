"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { need } from "@/lib/perms";

export type MarketRow = { barcode: string; name: string; unit: string; prices: Record<string, number> };

/** دفعة من ملف أسعار المنافسين */
export async function importMarket(rows: MarketRow[], stores: string[], day: string) {
  await need("prices.compare", "prices.edit");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("market_import", { p_rows: rows, p_stores: stores, p_day: day || null });
  if (error) return { error: error.message.replace(/^.*?ERROR:\s*/, "") };
  revalidatePath("/prices/compare");
  return { ok: data as { rows: number; new: number; prices: number; matched: number; total: number } };
}

const msg = (e: { message: string }) => e.message.replace(/^.*?ERROR:\s*/, "");

/** خانة واحدة في الشيت: سعر ماركت لصنف النهارده (فاضي = مسح) */
export async function setMarketPrice(barcode: string, store: string, price: number | null) {
  await need("prices.compare", "prices.edit");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("market_set_price", { p_barcode: barcode, p_store: store, p_price: price, p_day: null });
  return error ? { error: msg(error) } : { ok: true };
}

export async function addMarketProduct(fd: FormData) {
  await need("prices.compare", "prices.edit");
  const sb = await supabaseServer();
  const bc = String(fd.get("barcode") ?? "").trim();
  const { error } = await sb.rpc("market_add_product", { p_barcode: bc, p_name: String(fd.get("name") ?? ""), p_unit: String(fd.get("unit") ?? "") });
  revalidatePath("/prices/compare");
  const { redirect } = await import("next/navigation");
  redirect(`/prices/compare?${error ? "err=" + encodeURIComponent(msg(error)) : "q=" + encodeURIComponent(bc) + "&ok=" + encodeURIComponent("اتضاف الصنف للشيت")}`);
}

export async function addMarketStore(fd: FormData) {
  await need("prices.compare", "prices.edit");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("market_add_store", { p_name: String(fd.get("name") ?? "") });
  revalidatePath("/prices/compare");
  const { redirect } = await import("next/navigation");
  redirect(`/prices/compare?${error ? "err=" + encodeURIComponent(msg(error)) : "ok=" + encodeURIComponent("اتضاف الماركت")}`);
}
