import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/** قايمة النواقص: منتجات عند محمود الفار / بن سليمان / بست واي ومش عندنا (export_gap_rows) → ملف إكسيل في التخزين.
 *  نفس توكن jobs.photo_fetch. بيرجّع { url, rows } */
type Row = { section: string; brand: string | null; title: string; src: string; img: string | null };

export async function POST(req: Request) {
  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ error: "no admin" }, { status: 500 });
  const { data: tok } = await sb.from("settings").select("value").eq("key", "jobs.photo_fetch").maybeSingle();
  const st = (tok?.value ?? {}) as { token?: string; until?: string };
  if (!st.token || req.headers.get("x-job-token") !== st.token || (st.until && new Date(st.until) < new Date())) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.rpc("export_gap_rows").range(from, from + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }

  const wb = new ExcelJS.Workbook();
  const font = { name: "Arial", size: 10 };
  const sections = [...new Set(rows.map((r) => r.section))];
  const order = (s: string) => (s === "باقي الأقسام" ? 2 : s.startsWith("ماركات") ? 1 : 0);
  sections.sort((a, b) => order(a) - order(b));

  const sum = wb.addWorksheet("الملخص", { views: [{ rightToLeft: true }] });
  sum.columns = [{ header: "القسم", key: "s", width: 28 }, { header: "عدد المنتجات الناقصة", key: "n", width: 20 }];
  for (const s of sections) sum.addRow({ s, n: rows.filter((r) => r.section === s).length });
  sum.addRow({});
  sum.addRow({ s: "المصدر: كتالوجات محمود الفار وبن سليمان وبست واي (كارفور يرفض السحب). المنتج يُحسب ناقصاً إذا لم يوجد صنف عندنا بنفس الماركة والطعم والحجم وأغلب الاسم." });

  for (const s of sections) {
    const ws = wb.addWorksheet(s.replace(/[:\\/?*[\]]/g, " ").slice(0, 31), { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
    ws.columns = [{ header: "الماركة", key: "b", width: 16 }, { header: "المنتج", key: "t", width: 60 }, { header: "موجود عند", key: "src", width: 14 }, { header: "الصورة", key: "img", width: 14 }];
    for (const r of rows.filter((x) => x.section === s)) {
      const row = ws.addRow({ b: r.brand ?? "", t: r.title, src: r.src, img: r.img ? { text: "افتح الصورة", hyperlink: r.img } : "" });
      if (r.img) row.getCell("img").font = { ...font, color: { argb: "FF0563C1" }, underline: true };
    }
    ws.autoFilter = { from: "A1", to: "D1" };
  }
  wb.eachSheet((ws) => { ws.getRow(1).font = { ...font, bold: true, color: { argb: "FFFFFFFF" } }; ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A2E" } }; ws.eachRow((r, i) => { if (i > 1) r.eachCell((c) => { if (!c.font?.underline) c.font = font; }); }); });

  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const file = `exports/nawaqes-${Date.now()}.xlsx`;
  const up = await sb.storage.from("items").upload(file, buf, { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", upsert: true });
  if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
  return NextResponse.json({ url: sb.storage.from("items").getPublicUrl(file).data.publicUrl, rows: rows.length, sections: sections.length });
}
