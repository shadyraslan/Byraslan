import { NextResponse } from "next/server";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** صور الأصناف بالباركود من Open Food Facts (مجانية). بتشتغل دفعات من الداتابيز (pg_cron) بتوكن في settings: jobs.photo_fetch.
 *  الصورة بتتظبط (حواف بيضا + المنتج في نص مربع أبيض) وتتحط على الصنف «محتاجة مراجعة». الصنف اللي ملوش صورة بيتعلّم عشان ميتسألش تاني. */
const UA = "ByRaslanMarket/1.0 (+https://byraslan.vercel.app)";

async function offImage(code: string): Promise<string | null> {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=image_front_url,image_url`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const j = (await r.json()) as { status?: number; product?: { image_front_url?: string; image_url?: string } };
  return j.status === 1 ? j.product?.image_front_url || j.product?.image_url || null : null;
}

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
  const st = (tok?.value ?? {}) as { token?: string; until?: string; found?: number; none?: number; failed?: number; done?: boolean };
  if (!st.token || req.headers.get("x-job-token") !== st.token || (st.until && new Date(st.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") || 40), 90);
  const t0 = Date.now();
  const { data: q, error } = await sb.rpc("photo_fetch_queue", { p_limit: limit });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const items = (q ?? []) as { id: number; codes: string[] }[];
  let found = 0, none = 0, failed = 0;
  const work = async (it: { id: number; codes: string[] }) => {
    try {
      let url: string | null = null;
      for (const c of it.codes.slice(0, 2)) { url = await offImage(c); if (url) break; }
      if (!url) { await sb.from("items").update({ photo_source: "off:none" }).eq("id", it.id); none++; return; }
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`img ${r.status}`);
      const out = await square(Buffer.from(await r.arrayBuffer()));
      const path = `item-${it.id}-off${Date.now()}.jpg`;
      const up = await sb.storage.from("items").upload(path, out, { contentType: "image/jpeg", upsert: true });
      if (up.error) throw new Error(up.error.message);
      const pub = sb.storage.from("items").getPublicUrl(path).data.publicUrl;
      await sb.from("items").update({ photo: pub, photo_source: "off", photo_pending: true, photo_normalized_at: new Date().toISOString() }).eq("id", it.id);
      found++;
    } catch {
      await sb.from("items").update({ photo_source: "off:error" }).eq("id", it.id); failed++;
    }
  };
  // ٥ في نفس الوقت (Open Food Facts بيسمح بحوالي ١٠٠ طلب في الدقيقة)
  // بنوقف بدري قبل حد الـ٦٠ ثانية بتاع السيرفر، والباقي في الدفعة الجاية
  let tried = 0;
  for (let i = 0; i < items.length && Date.now() - t0 < 38000; i += 5) { const part = items.slice(i, i + 5); tried += part.length; await Promise.all(part.map(work)); }
  const next = { ...st, found: (st.found ?? 0) + found, none: (st.none ?? 0) + none, failed: (st.failed ?? 0) + failed, done: items.length < limit && tried === items.length, at: new Date().toISOString() };
  await sb.from("settings").update({ value: next }).eq("key", "jobs.photo_fetch");
  return NextResponse.json({ batch: tried, found, none, failed, done: next.done });
}
