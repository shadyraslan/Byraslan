import { NextResponse } from "next/server";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** ظبط مقاس صور المنتجات اللي اترفعت قبل كده (على السيرفر): نشيل الحواف البيضا، ونحط المنتج في نص مربع أبيض بهامش ثابت.
 *  بيشتغل بتوكن مؤقت متخزّن في الداتابيز (settings: jobs.photo_token)، والصورة الأصلية بتتحفظ في items.photo_original. */
export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: tok } = await sb.from("settings").select("value").eq("key", "jobs.photo_token").maybeSingle();
  const want = (tok?.value as { token?: string; until?: string } | null) ?? null;
  const got = req.headers.get("x-job-token");
  if (!want?.token || got !== want.token || (want.until && new Date(want.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const u = new URL(req.url);
  const offset = Number(u.searchParams.get("offset") || 0), limit = Math.min(Number(u.searchParams.get("limit") || 25), 40);
  const { data: items } = await sb.from("items").select("id,photo,photo_original").not("photo", "is", null).is("photo_normalized_at", null).order("id").range(offset, offset + limit - 1);
  const done: number[] = []; const failed: { id: number; error: string }[] = [];
  for (const it of items ?? []) {
    try {
      const r = await fetch(it.photo as string);
      if (!r.ok) throw new Error(`fetch ${r.status}`);
      const src = Buffer.from(await r.arrayBuffer());
      const flat = await sharp(src).rotate().flatten({ background: "#ffffff" }).toBuffer();
      let trimmed: Buffer;
      try { trimmed = await sharp(flat).trim({ background: "#ffffff", threshold: 20 }).toBuffer(); } catch { trimmed = flat; }
      const inner = await sharp(trimmed).resize(840, 840, { fit: "inside", withoutEnlargement: false }).toBuffer();
      const out = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: "#ffffff" } }).composite([{ input: inner, gravity: "center" }]).jpeg({ quality: 88 }).toBuffer();
      const path = `item-${it.id}-n${Date.now()}.jpg`;
      const { error } = await sb.storage.from("items").upload(path, out, { contentType: "image/jpeg", upsert: true });
      if (error) throw new Error(error.message);
      const url = sb.storage.from("items").getPublicUrl(path).data.publicUrl;
      await sb.from("items").update({ photo: url, photo_original: it.photo_original ?? it.photo, photo_normalized_at: new Date().toISOString() }).eq("id", it.id);
      done.push(it.id as number);
    } catch (e) { failed.push({ id: it.id as number, error: (e as Error).message }); }
  }
  return NextResponse.json({ done: done.length, failed, more: (items ?? []).length === limit });
}
