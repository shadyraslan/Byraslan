"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, can, need } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";

export async function saveMins(fd: FormData) {
  await need("stock.min");
  const sb = await supabaseServer();
  const item = Number(fd.get("item"));
  const num = (v: FormDataEntryValue | null) => { const t = String(v ?? "").trim(); return t === "" ? null : Number(t); };
  const locs = [...new Set([...fd.keys()].filter((k) => k.startsWith("min:")).map((k) => k.slice(4)))];
  // الخانة الفاضية = مفيش حد أدنى (صفر) / مفيش إنتاج أوتوماتيك
  const up = locs.map((loc) => { const mn = num(fd.get(`min:${loc}`)); const mk = num(fd.get(`make:${loc}`));
    return { item_id: item, location_id: loc, min_qty: mn != null && mn >= 0 ? mn : 0, make_qty: mk != null && mk > 0 ? mk : null, updated_at: new Date().toISOString() }; });
  if (up.length) { const { error } = await sb.from("stock_min").upsert(up); if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message)}`); }
  revalidatePath(`/items/${item}`);
  redirect(`/items/${item}?ok=1`);
}
export async function setPhoto(item: number, url: string) {
  await need("items.edit");
  const sb = await supabaseServer();
  // الصورة اتظبطت في المتصفح قبل الرفع (مربع أبيض والمنتج في النص)
  await sb.from("items").update({ photo: url, photo_normalized_at: new Date().toISOString() }).eq("id", item);
  revalidatePath(`/items/${item}`);
}

/** رصيد صنف السوبر ماركت يتعدل من السيستم (من غير الشيت) — الأصناف اللي بالأطباق رصيدها بالأطباق بس */
export async function setStock(fd: FormData) {
  const me = await getMe();
  if (!["stock.adjust", "partner.manage", "partner.upload"].some((p) => can(me, p))) redirect("/dashboard");
  const sb = await supabaseServer();
  const item = Number(fd.get("item"));
  const { data, error } = await sb.rpc("stock_set", { p_item: item, p_loc: String(fd.get("loc")), p_qty: Number(fd.get("qty")), p_reason: String(fd.get("reason") || "") });
  if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message.replace(/^.*?ERROR:\s*/, ""))}`);
  revalidatePath(`/items/${item}`);
  revalidatePath("/stock");
  redirect(`/items/${item}?ok=${encodeURIComponent(`تم تعديل الرصيد (${Number(data) >= 0 ? "+" : ""}${Number(data)})`)}`);
}

/** حد إعادة الطلب من المورد لصنف السوبر ماركت (على مستوى الصنف — نفس عمود الشيت) */
export async function saveReorder(fd: FormData) {
  await need("purchase.edit");
  const sb = await supabaseServer();
  const item = Number(fd.get("item"));
  const n = (k: string) => { const v = String(fd.get(k) ?? "").trim(); return v === "" ? null : Math.max(Number(v) || 0, 0); };
  const { error } = await sb.from("items").update({ reorder_min: n("reorder_min"), reorder_qty: n("reorder_qty") }).eq("id", item);
  if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message)}`);
  revalidatePath(`/items/${item}`);
  redirect(`/items/${item}?ok=1`);
}

/** حذف صنف: لو مالوش أي حركة بيتمسح، لو ليه تاريخ بيتأرشف (يختفي والكود والباركود يتفكّوا) */
export async function deleteItem(fd: FormData) {
  await need("items.delete");
  const sb = await supabaseServer();
  const id = Number(fd.get("id"));
  const { data, error } = await sb.rpc("item_delete", { p_item: id });
  if (error) redirect(`/items/${id}?err=${encodeURIComponent(error.message.replace(/^.*?ERROR:\s*/, ""))}`);
  revalidatePath("/items");
  redirect(`/items?msg=${encodeURIComponent(data === "deleted" ? `الصنف «${fd.get("name")}» تم حذفه` : `الصنف «${fd.get("name")}» له حركات قديمة فتمت أرشفته: اختفى من كل مكان وأصبح الكود والباركود الخاصين به متاحين، وتاريخه في التقارير كما هو`)}`);
}

/** أقسام الصنف: قسم أساسي + أقسام إضافية يظهر فيها كمان في التطبيق */
export async function saveFamilies(fd: FormData) {
  await need("items.edit");
  const sb = await supabaseServer();
  const item = Number(fd.get("item"));
  const main = Number(fd.get("main")) || null;
  const extra = [...new Set(fd.getAll("extra").map(Number).filter((x) => x && x !== main))];
  const { error } = await sb.from("items").update({ family_id: main }).eq("id", item);
  if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message)}`);
  const { data: cur } = await sb.from("item_extra_families").select("family_id").eq("item_id", item);
  const old = (cur ?? []).map((r) => Number(r.family_id));
  const gone = old.filter((x) => !extra.includes(x));
  if (gone.length) await sb.from("item_extra_families").delete().eq("item_id", item).in("family_id", gone);
  const add = extra.filter((x) => !old.includes(x)).map((family_id) => ({ item_id: item, family_id }));
  if (add.length) await sb.from("item_extra_families").insert(add);
  revalidatePath(`/items/${item}`);
  redirect(`/items/${item}?ok=${encodeURIComponent("تم حفظ أقسام الصنف")}`);
}

/** مخزن الاستلام في المصنع للخامة/المستهلك */
export async function saveStore(fd: FormData) {
  await need("stock.edit", "items.edit");
  const sb = await supabaseServer();
  const item = Number(fd.get("item"));
  const store = String(fd.get("store") ?? "") || null;
  const { error } = await sb.from("items").update({ store_id: store }).eq("id", item);
  if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message)}`);
  revalidatePath(`/items/${item}`);
  redirect(`/items/${item}?ok=1`);
}

/** تعديل اسم الصنف — صلاحية items.rename أو items.edit (item_rename بيتأكد) */
export async function renameItem(fd: FormData) {
  const item = Number(fd.get("item"));
  const sb = await supabaseServer();
  const { error } = await sb.rpc("item_rename", { p_id: item, p_name: String(fd.get("name") ?? "") });
  if (error) redirect(`/items/${item}?err=${encodeURIComponent(error.message.replace(/^.*?ERROR:\s*/, ""))}`);
  revalidatePath(`/items/${item}`);
  revalidatePath("/items");
  redirect(`/items/${item}?ok=${encodeURIComponent("تم تعديل اسم الصنف")}`);
}
