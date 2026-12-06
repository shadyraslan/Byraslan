"use server";
import { need } from "@/lib/perms";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export async function saveRecipe(fd: FormData) {
  await need("items.edit", "prod.orders");
  const sb = await supabaseServer();
  const raws = fd.getAll("raw").map(String), qtys = fd.getAll("qty").map(String);
  const lines = raws.map((r, i) => ({ raw: Number(r), qty: Number(qtys[i]) || 0 })).filter((l) => l.raw && l.qty > 0);
  await sb.rpc("save_recipe", { p_product: Number(fd.get("item")), p_lines: lines });
  revalidatePath("/production/recipes");
}

export async function saveOverhead(fd: FormData) {
  await need("acc.close", "acc.pnl");
  const sb = await supabaseServer();
  await sb.rpc("set_overhead", { p_rate: Number(fd.get("rate")) || 0 });
  revalidatePath("/production/recipes");
}
