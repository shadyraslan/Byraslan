import { NextResponse } from "next/server";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** معاينة: شبكة صغيرة من صور (لينكات) كـ JPEG base64 — لفحص علامات مائية أو جودة قبل الاستخدام. نفس توكن jobs.photo_fetch.
 *  body: { urls: string[] (لحد 12), size?: number } */
export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: tok } = await sb.from("settings").select("value").eq("key", "jobs.photo_fetch").maybeSingle();
  const st = (tok?.value ?? {}) as { token?: string; until?: string };
  if (!st.token || req.headers.get("x-job-token") !== st.token || (st.until && new Date(st.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { urls, size = 200 } = (await req.json()) as { urls: string[]; size?: number };
  const list = (urls ?? []).slice(0, 12);
  const cols = Math.min(4, list.length), rows = Math.ceil(list.length / 4);
  const tiles = await Promise.all(list.map(async (u) => {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); return await sharp(Buffer.from(await r.arrayBuffer())).flatten({ background: "#ffffff" }).resize(size, size, { fit: "contain", background: "#ffffff" }).jpeg().toBuffer(); }
    catch { return await sharp({ create: { width: size, height: size, channels: 3, background: "#ff0000" } }).jpeg().toBuffer(); }
  }));
  const img = await sharp({ create: { width: cols * size, height: rows * size, channels: 3, background: "#ffffff" } })
    .composite(tiles.map((t, i) => ({ input: t, left: (i % 4) * size, top: Math.floor(i / 4) * size }))).jpeg({ quality: 70 }).toBuffer();
  return NextResponse.json({ b64: img.toString("base64") });
}
