"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { downloadXlsx } from "@/lib/xlsxTemplate";
import { importRecipes, type RecipeRow } from "./actions";

const H = ["المنتج", "وحدة المنتج", "الخامة", "وحدة الخامة", "الكمية لكل ١ وحدة منتج", "تكلفة الخامة (اختياري)"];

/** قالب الوصفات (إكسل) ورفعه: سطر لكل خامة في كل منتج */
export default function RecipeImport({ current }: { current: { product: string; product_unit: string; raw: string; raw_unit: string; qty: number; cost: number | null }[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const template = () => downloadXlsx({
    file: "وصفات-روستوز.xlsx", sheet: "الوصفات", headers: H, emptyRows: 300,
    rows: current.length ? current.map((c) => ({ [H[0]]: c.product, [H[1]]: c.product_unit, [H[2]]: c.raw, [H[3]]: c.raw_unit, [H[4]]: c.qty, [H[5]]: c.cost ?? "" }))
      : [{ [H[0]]: "شيش طاووق", [H[1]]: "كجم", [H[2]]: "صدور فراخ بدون عضم", [H[3]]: "كجم", [H[4]]: 1.1, [H[5]]: "" },
         { [H[0]]: "شيش طاووق", [H[1]]: "كجم", [H[2]]: "تتبيلة شيش طاووق", [H[3]]: "كجم", [H[4]]: 0.05, [H[5]]: "" },
         { [H[0]]: "شيش طاووق", [H[1]]: "كجم", [H[2]]: "طبق فوم كيلو", [H[3]]: "قطعة", [H[4]]: 1, [H[5]]: "" }],
    lists: { [H[1]]: ["كجم", "قطعة", "علبة"], [H[3]]: ["كجم", "جم", "قطعة", "لتر", "رول"] },
  });
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null);
    const wb = XLSX.read(await f.arrayBuffer());
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
    const rows: RecipeRow[] = raw.map((r) => ({
      product: String(r[H[0]] ?? ""), product_unit: String(r[H[1]] ?? ""), raw: String(r[H[2]] ?? ""), raw_unit: String(r[H[3]] ?? ""),
      qty: String(r[H[4]] ?? ""), raw_cost: String(r[H[5]] ?? ""),
    })).filter((r) => r.product.trim() || r.raw.trim());
    if (!rows.length) return setMsg({ t: "الملف فارغ أو العناوين غير مطابقة للقالب", err: true });
    start(async () => {
      const r = await importRecipes(rows);
      if (r.err) return setMsg({ t: r.err, err: true });
      const bad = r.bad ?? [];
      setMsg({ t: `تم حفظ وصفات ${r.products} منتج — منتجات جديدة ${r.new_products} — خامات جديدة ${r.new_raws}${bad.length ? ` — ${bad.length} سطر لم تتم قراءته: ${bad.map((b) => `سطر ${b.row}`).join("، ")}` : ""}`, err: bad.length > 0 && !r.products });
      router.refresh();
    });
  };
  return (
    <div className="card" style={{ display: "grid", gap: 8 }}>
      <b>📥 الوصفات من إكسل</b>
      <div className="muted" style={{ fontSize: 13 }}>سطر لكل خامة في كل منتج: المنتج، الخامة، الكمية التي تُنتج ١ كيلو (أو قطعة) منتج شاملة التصافي — وأيضاً الأطباق والأكياس.
        أي منتج أو خامة غير موجودين يُنشآن تلقائياً (والخامة تذهب لمخزنها من اسمها). وصفة كل منتج في الملف تُستبدل بما في الملف.</div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn" onClick={template}>⬇ نزّل القالب{current.length ? " (فيه الوصفات الحالية)" : ""}</button>
        <label className="btn pri" style={{ cursor: "pointer" }}>{busy ? "جارٍ الرفع…" : "⬆ ارفع الملف"}<input type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
      </div>
      {msg && <div className={msg.err ? "badmsg" : "okmsg"}>{msg.t}</div>}
    </div>
  );
}
