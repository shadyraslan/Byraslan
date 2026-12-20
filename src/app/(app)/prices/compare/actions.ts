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
