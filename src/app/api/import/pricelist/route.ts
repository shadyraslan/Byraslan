import { NextResponse } from "next/server";
import { createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BLOB } from "./data";

export const runtime = "nodejs";
export const maxDuration = 60;

/** تحميل ملف الأسعار (مرة واحدة): الملف مشفّر في الكود، والمفتاح والتوكن في الداتابيز (settings: jobs.pricelist). بيتنادى بجزء: ?from=0&to=1000 */
export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: s } = await sb.from("settings").select("value").eq("key", "jobs.pricelist").maybeSingle();
  const cfg = (s?.value ?? null) as { key?: string; token?: string; until?: string } | null;
  if (!cfg?.token || !cfg.key || req.headers.get("x-job-token") !== cfg.token || (cfg.until && new Date(cfg.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const buf = Buffer.from(BLOB, "base64");
  const d = createDecipheriv("aes-256-gcm", Buffer.from(cfg.key, "hex"), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(buf.length - 16));
  const rows = JSON.parse(gunzipSync(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()])).toString("utf8")) as unknown[];
  const u = new URL(req.url);
  const from = Number(u.searchParams.get("from") || 0), to = Math.min(Number(u.searchParams.get("to") || rows.length), rows.length);
  const out: unknown[] = [];
  for (let i = from; i < to; i += 250) {
    const { data, error } = await sb.rpc("pricelist_load", { p_rows: rows.slice(i, Math.min(i + 250, to)) });
    out.push(error ? { at: i, error: error.message } : data);
  }
  return NextResponse.json({ total: rows.length, from, to, out });
}
