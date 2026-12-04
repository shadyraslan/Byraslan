import { NextResponse } from "next/server";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { compose, cutout } from "@/lib/catArt";

export const runtime = "nodejs";
export const maxDuration = 60;

/** صورة القسم من منتجاته على خلفية الرخامة (public/cat-bg.jpg).
 *  body: { family_id, item_ids?: number[] (لحد ٥), n?: 3|4|5, apply?: boolean, preview?: boolean }
 *  من غير item_ids: بنختار أصناف ليها صور من القسم وأقسامه الفرعية، ماركات مختلفة. apply = تتحط صورة القسم. نفس توكن jobs.photo_fetch. */
export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: tok } = await sb.from("settings").select("value").eq("key", "jobs.photo_fetch").maybeSingle();
  const st = (tok?.value ?? {}) as { token?: string; until?: string };
  if (!st.token || req.headers.get("x-job-token") !== st.token || (st.until && new Date(st.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json()) as { family_id: number; item_ids?: number[]; n?: number; apply?: boolean; preview?: boolean };
  const n = Math.min(5, Math.max(1, body.n ?? 4));

  let picks: { id: number; name: string; photo: string }[] = [];
  if (body.item_ids?.length) {
    const { data } = await sb.from("items").select("id,name,photo").in("id", body.item_ids.slice(0, 5)).not("photo", "is", null);
    picks = body.item_ids.map((id) => (data ?? []).find((x) => x.id === id)).filter(Boolean) as typeof picks;
  } else {
    const { data: fams } = await sb.from("families").select("id").or(`id.eq.${body.family_id},parent_id.eq.${body.family_id}`);
    const ids = (fams ?? []).map((f) => f.id);
    const { data } = await sb.from("items").select("id,name,photo,featured").in("family_id", ids).eq("active", true).is("deleted_at", null).not("photo", "is", null).limit(400);
    const seen = new Set<string>();
    const pool = (data ?? []).sort((a, b) => Number(b.featured) - Number(a.featured) || Math.random() - 0.5);
    for (const it of pool) { const brand = it.name.trim().split(/\s+/)[0]; if (seen.has(brand)) continue; seen.add(brand); picks.push(it); if (picks.length >= n) break; }
  }
  if (!picks.length) return NextResponse.json({ error: "no items with photos" }, { status: 400 });

  const cuts = (await Promise.all(picks.map(async (p) => {
    try { const r = await fetch(p.photo, { signal: AbortSignal.timeout(15000) }); if (!r.ok) return null; return await cutout(Buffer.from(await r.arrayBuffer())); } catch { return null; }
  }))).filter(Boolean) as Buffer[];
  const bg = Buffer.from(await (await fetch(new URL("/cat-bg.jpg", req.url))).arrayBuffer());
  const img = await compose(bg, cuts);
  const file = `cat-${body.family_id}-${Date.now()}.jpg`;
  const up = await sb.storage.from("items").upload(file, img, { contentType: "image/jpeg", upsert: true });
  if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
  const url = sb.storage.from("items").getPublicUrl(file).data.publicUrl;
  if (body.apply) await sb.from("families").update({ image: url }).eq("id", body.family_id);
  const preview = body.preview ? (await sharp(img).resize(260, 260).jpeg({ quality: 60 }).toBuffer()).toString("base64") : undefined;
  return NextResponse.json({ url, items: picks.map((p) => p.name), preview });
}
