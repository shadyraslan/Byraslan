import { NextResponse } from "next/server";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** صور من لينكات (مثلاً ملف رجع من ChatGPT: باركود + لينك صورة). بتتنزل على سيرفرنا وتتظبط مربعة بخلفية بيضا،
 *  وتتحط على الصنف «محتاجة مراجعة» (photo_source = source). نفس توكن jobs.photo_fetch. */
const UA = "Mozilla/5.0 (compatible; ByRaslanMarket/1.0)";

async function square(src: Buffer) {
  const flat = await sharp(src).rotate().flatten({ background: "#ffffff" }).toBuffer();
  let trimmed: Buffer;
  try { trimmed = await sharp(flat).trim({ background: "#ffffff", threshold: 20 }).toBuffer(); } catch { trimmed = flat; }
  const inner = await sharp(trimmed).resize(840, 840, { fit: "inside", withoutEnlargement: false }).toBuffer();
  return sharp({ create: { width: 1000, height: 1000, channels: 3, background: "#ffffff" } }).composite([{ input: inner, gravity: "center" }]).jpeg({ quality: 86 }).toBuffer();
}

export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: tok } = await sb.from("settings").select("value").eq("key", "jobs.photo_fetch").maybeSingle();
  const st = (tok?.value ?? {}) as { token?: string; until?: string };
  if (!st.token || req.headers.get("x-job-token") !== st.token || (st.until && new Date(st.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json()) as { source?: string; items: { code?: string; id?: number; url: string }[] };
  const source = body.source || "link";
  const out: { code?: string; ok: boolean; error?: string }[] = [];
  await Promise.all((body.items ?? []).slice(0, 40).map(async ({ code, id, url }) => {
    code = code ?? String(id);
    try {
      const b = id ? { item_id: id } : (await sb.from("item_barcodes").select("item_id").eq("code", code).maybeSingle()).data;
      if (!b) throw new Error("no item");
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/*" }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`img ${r.status}`);
      const img = await square(Buffer.from(await r.arrayBuffer()));
      const path = `item-${b.item_id}-${source}${Date.now()}.jpg`;
      const up = await sb.storage.from("items").upload(path, img, { contentType: "image/jpeg", upsert: true });
      if (up.error) throw new Error(up.error.message);
      const pub = sb.storage.from("items").getPublicUrl(path).data.publicUrl;
      await sb.from("items").update({ photo: pub, photo_source: source, photo_pending: true, photo_normalized_at: new Date().toISOString() }).eq("id", b.item_id);
      out.push({ code, ok: true });
    } catch (e) { out.push({ code, ok: false, error: (e as Error).message }); }
  }));
  return NextResponse.json({ ok: out.filter((x) => x.ok).length, out });
}
