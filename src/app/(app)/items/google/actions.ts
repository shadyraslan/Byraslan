"use server";
import { revalidatePath } from "next/cache";
import { need } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";

/** بيجيب الصورة من اللينك اللي الموظف لزقه (من جوجل أو أي موقع) ويرجعها للمتصفح عشان تتظبط وتترفع.
 *  المتصفح مش بيقدر يقرا صور المواقع التانية مباشرة، فبنجيبها من السيرفر. */
export async function fetchImage(url: string): Promise<{ data?: string; type?: string; error?: string }> {
  await need("items.edit");
  let u: URL;
  try { u = new URL(url.trim()); } catch { return { error: "هذا الرابط غير صحيح" }; }
  if (!/^https?:$/.test(u.protocol)) return { error: "اللينك لازم يبدأ بـ http" };
  // لينكات صفحة نتايج جوجل نفسها: نطلع منها لينك الصورة الأصلي
  const inner = u.searchParams.get("imgurl") || u.searchParams.get("mediaurl");
  if (inner) { try { u = new URL(inner); } catch { /* نكمل باللينك زي ما هو */ } }
  if (/(^|\.)instashop\.|mahmoudelfar|trimmed_/i.test(u.href)) return { error: "هذه الصور عليها علامة مائية — اختر صورة من مكان آخر" };
  try {
    const r = await fetch(u.href, { headers: { "User-Agent": "Mozilla/5.0", Accept: "image/*" }, signal: AbortSignal.timeout(15000), redirect: "follow" });
    if (!r.ok) return { error: `الموقع رفض (${r.status}) — جرّب صورة أخرى` };
    const type = (r.headers.get("content-type") || "").split(";")[0];
    if (!type.startsWith("image/")) return { error: "هذا الرابط ليس رابط صورة — اضغط كليك يمين على الصورة واختر «نسخ عنوان الصورة»" };
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8_000_000) return { error: "الصورة كبيرة جداً" };
    if (buf.length < 3000) return { error: "الصورة صغيرة جداً — افتحها أولاً وانسخ الصورة الكبيرة" };
    return { data: buf.toString("base64"), type };
  } catch { return { error: "تعذّر جلب الصورة — جرّب صورة أخرى" }; }
}

/** الصورة اتظبطت في المتصفح واترفعت: تتحط على الصنف ومش محتاجة مراجعة (الموظف هو اللي اختارها) */
export async function setManualPhoto(item: number, url: string) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("items").update({ photo: url, photo_source: "manual", photo_pending: false, photo_normalized_at: new Date().toISOString() }).eq("id", item);
  revalidatePath("/items/google");
}

/** «مش لاقي صورة»: الصنف يتأخر لآخر القايمة لحد ما حد يصوّره */
export async function skipItem(item: number) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("items").update({ photo_source: "manual:none" }).eq("id", item);
  revalidatePath("/items/google");
}

/** الصورة اللي اتحطت غلط: تتشال والصنف يرجع لقايمة «من غير صورة».
 *  photo_source = 'off:cleared' عشان مهمة سحب الصور متنزّلش نفس الصورة تاني (photo_job_kick بيسيب أي off:) */
export async function clearPhoto(item: number) {
  await need("items.edit");
  const sb = await supabaseServer();
  await sb.from("items").update({ photo: null, photo_source: "off:cleared", photo_pending: false }).eq("id", item);
  revalidatePath("/items/google");
}
