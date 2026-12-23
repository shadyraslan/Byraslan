"use server";
import { need } from "@/lib/perms";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

const pluOf = (v: FormDataEntryValue | null) => { const d = String(v ?? "").replace(/\D/g, ""); return d ? d.padStart(5, "0") : null; };
const intOf = (v: FormDataEntryValue | null) => { const n = parseInt(String(v ?? ""), 10); return Number.isFinite(n) && n > 0 ? n : null; };

export async function updateItem(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("items").update({ scale_plu: pluOf(fd.get("scale_plu")), shelf_days: intOf(fd.get("shelf_days")), icon: String(fd.get("icon") || "").trim() || null }).eq("id", Number(fd.get("id")));
  revalidatePath("/items");
}

const tagsOf = (s: string) => [...new Set(s.split(/[\s,،]+/).map((t) => t.replace(/^#/, "").trim()).filter(Boolean))];

export async function addItem(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  const fam = String(fd.get("family_id") || "");
  const { data } = await sb
    .from("items")
    .insert({
      name: String(fd.get("name")).trim(),
      arm: String(fd.get("arm")),
      unit: String(fd.get("unit")),
      family_id: fam ? Number(fam) : null,
      tags: tagsOf(String(fd.get("tags") || "")),
      kind: String(fd.get("kind") || "product"),
      scale_plu: pluOf(fd.get("scale_plu")),
      shelf_days: intOf(fd.get("shelf_days")),
      sold_by: String(fd.get("unit")) === "قطعة" ? "piece" : "weight",
      icon: String(fd.get("icon") || "").trim() || null,
    })
    .select("id")
    .single();
  const bc = String(fd.get("barcode") || "").trim();
  if (data && bc) await sb.from("item_barcodes").insert({ code: bc, item_id: data.id });
  revalidatePath("/items");
}

export async function addFamily(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  const p = String(fd.get("parent_id") || "");
  await sb.from("families").insert({
    name: String(fd.get("name")).trim(),
    arm: String(fd.get("arm")),
    parent_id: p ? Number(p) : null,
    tag: String(fd.get("tag") || "").replace(/^#/, "").trim() || null,
    icon: String(fd.get("icon") || "").trim() || null,
    color: String(fd.get("color") || "").trim() || null,
  });
  revalidatePath("/items");
}

// شكل العائلة في التطبيق: الأيقونة واللون والترتيب
export async function updateFamily(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("families").update({
    name: String(fd.get("name") || "").trim(),
    icon: String(fd.get("icon") || "").trim() || null,
    color: String(fd.get("color") || "").trim() || null,
    sort: Number(fd.get("sort") || 100),
  }).eq("id", Number(fd.get("id")));
  revalidatePath("/items");
}

/** حذف عائلة: أصنافها والعائلات اللي تحتها بيتنقلوا للعائلة المختارة (أو من غير عائلة) */
export async function deleteFamily(fd: FormData) {
  await need("items.delete");
  const sb = await supabaseServer();
  const to = String(fd.get("to") || "");
  const { data, error } = await sb.rpc("family_delete", { p_fam: Number(fd.get("id")), p_to: to ? Number(to) : null });
  revalidatePath("/items");
  const r = data as { items: number; families: number } | null;
  redirect(`/items?msg=${encodeURIComponent(error ? `❌ ${error.message.replace(/^.*?ERROR:\s*/, "")}` : `العائلة «${fd.get("name")}» تم حذفها${r?.items ? ` — ${r.items} صنف تم نقلها` : ""}${r?.families ? ` و${r.families} قسم فرعي` : ""}`)}`);
}

/** القسم الفرعي يتنقل تحت قسم رئيسي تاني (أو يبقى رئيسي) */
export async function moveFamily(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  const id = Number(fd.get("id")); const p = String(fd.get("parent") || "");
  if (p && Number(p) === id) return;
  await sb.from("families").update({ parent_id: p ? Number(p) : null }).eq("id", id);
  revalidatePath("/items");
}

export async function setFamilyImage(id: number, url: string | null) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("families").update({ image: url }).eq("id", id);
  revalidatePath("/items");
}

/** تعديل الاسم أو الحذف من القايمة: عمر على طول، والباقي طلب لعمر */
export async function quickItem(id: number, kind: "rename" | "delete", name?: string): Promise<{ ok: boolean; res?: string; error?: string }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("item_quick", { p_item: id, p_kind: kind, p_name: name ?? null });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/items");
  return { ok: true, res: String(data) };
}
