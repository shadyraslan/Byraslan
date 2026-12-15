"use client";
import { useState } from "react";
import * as XLSX from "xlsx";
import { supabaseBrowser } from "@/lib/supabase/client";
import { downloadXlsx } from "@/lib/xlsxTemplate";
import { setPhoto } from "../[id]/actions";
import { enqueue, type Job } from "@/lib/uploadQueue";
import { squareImage } from "@/lib/squareImage";

type Loc = { id: string; name: string };
type Item = { id?: number; photo?: string | null; code: string | null; name: string; arm: string; unit: string | null; sold_by: string | null; kind: string | null; scale_plu: string | null; cost: number | null; shelf_days: number | null; active: boolean; family: string | null; group: string | null; barcodes: string; prices: Record<string, Record<string, number>>; maker?: string | null; size?: string | null; reorder_min?: number | null; reorder_qty?: number | null };
type Res = { rows: number; added: number; updated: number; prices: number; hidden_demo: number; errors: { row: number; name: string; error: string }[]; prices_skipped: boolean; internal?: number; stock?: number };

const ARM: Record<string, string> = { rostos: "روستوز", market: "ماركت", oricci: "تودزي" };
const SOLD: Record<string, string> = { weight: "وزن", piece: "قطعة", pack: "علبة" };
// النوع: منتج بيتباع، أو خامة داخلة المصنع، أو تغليف، أو خلطة/تتبيلة
const KIND: Record<string, string> = { product: "منتج", raw: "خامة", pack: "تغليف", mix: "خلطة" };
// أسامي قديمة للأعمدة (الشيتات اللي اتنزلت قبل كده)
const ALIAS: Record<string, string> = { "المجموعة": "القسم", "العائلة": "القسم الفرعي" };
// عناوين الأعمدة الثابتة ← المفتاح
const COLS: [string, string][] = [
  ["الكود", "code"], ["الاسم", "name"], ["البراند", "arm"], ["القسم", "group"], ["القسم الفرعي", "family"], ["الوحدة", "unit"], ["بيتباع بـ", "sold_by"],
  ["الباركود", "barcodes"], ["الماركة (المُصنّع)", "maker"], ["الحجم / العبوة", "size"], ["المورد", "supplier"], ["حد إعادة الطلب", "reorder_min"], ["كمية الطلب", "reorder_qty"],
  ["كود الميزان", "plu"], ["النوع", "kind"], ["التكلفة", "cost"], ["الصلاحية (يوم)", "shelf_days"], ["شغال", "active"],
  ["سعر البيع المباشر (كل الفروع)", "price_direct"], ["سعر التطبيق (كل الفروع)", "price_app"],
];

/** رفع الأصناف والعائلات والباركود والأسعار من ملف إكسل واحد — ونفس الملف بيتنزّل بالموجود عشان تعدّل عليه */
type Lists = { groups: string[]; families: string[]; suppliers: string[] };
type Issue = { err: string; fix: string };

/** اقتراح تعديل لكل غلط بيرجع من السيستم */
const suggest = (e: string): string =>
  /موجود قبل كده/.test(e) ? "الصنف موجود: إذا أردت تحديثه اكتب كوده في عمود «الكود» (الظاهر في الرسالة)، أو علّم «حدّث» قبل الرفع. إذا كان صنفاً آخر فعلاً غيّر اسمه أو الباركود"
  : /الباركود .* متسجّل على/.test(e) ? "هذا الباركود مسجّل على صنف آخر: تأكد منه، أو احذفه من هذا السطر"
  : /الاسم فاضي/.test(e) ? "اكتب اسم الصنف"
  : /duplicate key|unique/i.test(e) ? "هذا الكود مسجّل على صنف آخر: غيّر الكود أو اكتب كود الصنف الصحيح"
  : /invalid input syntax for type (numeric|integer)|numeric/i.test(e) ? "توجد خانة أرقام (السعر / التكلفة / الرصيد / الصلاحية / حد الطلب) مكتوب فيها نص: اكتب رقماً فقط"
  : /invalid input syntax for type boolean/i.test(e) ? "عمود «فعّال» يجب أن يكون «نعم» أو «لا»"
  : /violates foreign key|location/i.test(e) ? "اسم الفرع في عنوان العمود غير صحيح: نزّل القالب مرة أخرى وانسخ العناوين منه"
  : "راجع هذا السطر وصحّحه وارفعه مرة أخرى";

export default function Importer({ items, locs, lists }: { items: Item[]; locs: Loc[]; lists: Lists }) {
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [fname, setFname] = useState("");
  const [hideDemo, setHideDemo] = useState(true);
  const [upd, setUpd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [warn, setWarn] = useState<string[]>([]);
  const [block, setBlock] = useState<string[]>([]);
  // نسخة من الشيت زي ما هو + أخطاء كل سطر، عشان تنزل نفس الشيت وجنب كل سطر غلط سببه واقتراح التعديل
  const [sheet, setSheet] = useState<{ headers: string[]; raw: Record<string, unknown>[]; src: number[]; pre: Map<number, Issue> } | null>(null);
  const [rowErr, setRowErr] = useState<Map<number, Issue> | null>(null);

  // القوايم المنسدلة: أي خانة ليها اختيارات محددة بتتختار من القايمة بدل الكتابة باليد
  const dd: Record<string, string[]> = {
    "القسم": lists.groups, "القسم الفرعي": lists.families, "المورد": lists.suppliers,
    "البراند": Object.values(ARM), "بيتباع بـ": Object.values(SOLD), "النوع": Object.values(KIND), "الوحدة": ["كجم", "قطعة", "علبة", "لتر"], "شغال": ["أيوه", "لا"],
  };
  // صور المنتجات بالجملة: اسم كل صورة = الباركود (أو كود الصنف)
  const [imgMsg, setImgMsg] = useState<string | null>(null);
  const bulkImages = (files: FileList | null) => {
    if (!files?.length) return;
    const sb = supabaseBrowser(); const miss: string[] = []; const jobs: Job[] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith("image/")) { miss.push(f.name); continue; }
      const key = f.name.replace(/\.[^.]+$/, "").trim();
      // الاسم = باركود الصنف، أو كوده، أو كود الميزان (PLU) بتاعه
      const it = items.find((i) => i.barcodes.split(/[,\s]+/).includes(key) || (i.code ?? "") === key || (i.scale_plu ?? "") === key);
      if (!it?.id) { miss.push(f.name); continue; }
      const id = it.id;
      jobs.push({ name: f.name, run: async () => {
        // كل الصور بمقاس واحد: المنتج في نص مربع أبيض
        const sq = await squareImage(f).catch(() => null);
        const path = sq ? `item-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg` : `item-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${(f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg"}`;
        const { error } = await sb.storage.from("items").upload(path, sq ?? f, { contentType: sq ? "image/jpeg" : f.type, upsert: true });
        if (error) return error.message;
        await setPhoto(id, sb.storage.from("items").getPublicUrl(path).data.publicUrl);
        return null;
      } });
    }
    enqueue("رفع الصور", jobs);
    setImgMsg(`${jobs.length ? `جارٍ رفع ${jobs.length} صورة في الخلفية — تقدر تكمّل شغلك في أي شاشة، والتقدّم ظاهر تحت` : "مفيش صور اتربطت بأصناف"}${miss.length ? ` — لم يُربط ${miss.length}: ${miss.slice(0, 8).join("، ")}${miss.length > 8 ? "…" : ""} (اسم الصورة يجب أن يكون الباركود أو كود الصنف أو كود الميزان)` : ""}`);
  };
  // الصور اللي اترفعت قبل كده: نفس الظبط (بيشتغل في الخلفية)
  const fixAll = () => {
    const sb = supabaseBrowser();
    const L = items.filter((i) => i.id && i.photo);
    enqueue("ظبط مقاس الصور", L.map((it) => ({ name: it.name, run: async () => {
      const r = await fetch(it.photo!, { cache: "no-store" });
      if (!r.ok) return `مقدرتش أفتح الصورة (${r.status})`;
      const sq = await squareImage(await r.blob());
      const path = `item-${it.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
      const { error } = await sb.storage.from("items").upload(path, sq, { contentType: "image/jpeg", upsert: true });
      if (error) return error.message;
      await setPhoto(it.id!, sb.storage.from("items").getPublicUrl(path).data.publicUrl);
      return null;
    } })));
    setImgMsg(`جارٍ ضبط ${L.length} صورة في الخلفية — التقدّم ظاهر تحت`);
  };
  const headers = [...COLS.map((c) => c[0]), ...locs.flatMap((l) => [`مباشر: ${l.name}`, `تطبيق: ${l.name}`, `رصيد: ${l.name}`])];
  // قالب الخامات: اللي بيدخل المصنع (فراخ خام، توابل، تغليف…) — النوع «خامة» أو «تغليف» أو «خلطة»
  const raws = () => {
    const H = ["الكود", "الباركود", "الاسم", "البراند", "النوع", "القسم", "القسم الفرعي", "الوحدة", "بيتباع بـ", "المورد", "التكلفة", "الصلاحية (يوم)"];
    const ex = [
      { "الكود": "RAW-001", "الاسم": "فراخ بيضاء كاملة (خام)", "البراند": "روستوز", "النوع": "خامة", "القسم": "خامات المصنع", "القسم الفرعي": "دواجن خام", "الوحدة": "كجم", "بيتباع بـ": "وزن", "المورد": "اسم المورد", "التكلفة": 95, "الصلاحية (يوم)": 3 },
      { "الكود": "RAW-101", "الاسم": "بهارات شاورما", "البراند": "روستوز", "النوع": "خامة", "القسم": "خامات المصنع", "القسم الفرعي": "توابل", "الوحدة": "كجم", "بيتباع بـ": "وزن", "التكلفة": 220, "الصلاحية (يوم)": 180 },
      { "الكود": "PK-001", "الاسم": "طبق فوم 1 كجم", "البراند": "روستوز", "النوع": "تغليف", "القسم": "خامات المصنع", "القسم الفرعي": "تغليف", "الوحدة": "قطعة", "بيتباع بـ": "قطعة", "التكلفة": 2.5 },
    ];
    downloadXlsx({ file: "قالب-الخامات.xlsx", sheet: "الخامات", headers: H, rows: ex, textCols: ["الكود", "الباركود"], lists: dd });
  };
  // قالب السوبرماركت: الأعمدة اللي محتاجها بس، والباركود نص عشان الإكسل مايبوّظش الأرقام الطويلة
  const market = () => {
    const H = ["الكود", "الباركود", "الاسم", "الماركة (المُصنّع)", "الحجم / العبوة", "القسم", "القسم الفرعي", "بيتباع بـ", "المورد", "التكلفة", "سعر البيع المباشر (كل الفروع)", "سعر التطبيق (كل الفروع)", "حد إعادة الطلب", "كمية الطلب", ...locs.map((l) => `رصيد: ${l.name}`)];
    const ex = [
      { "الكود": "1001", "الباركود": "6221234567890", "الاسم": "زيت عباد الشمس 1 لتر", "الماركة (المُصنّع)": "عافية", "الحجم / العبوة": "1 لتر", "القسم": "البقالة", "القسم الفرعي": "زيوت وسمن", "بيتباع بـ": "قطعة", "المورد": "اسم المورد", "التكلفة": 82, "سعر البيع المباشر (كل الفروع)": 95, "سعر التطبيق (كل الفروع)": 99, "حد إعادة الطلب": 12, "كمية الطلب": 24 },
      { "الكود": "1002", "الباركود": "", "الاسم": "طماطم (سايب)", "القسم": "خضار وفاكهة", "القسم الفرعي": "خضار", "بيتباع بـ": "وزن", "التكلفة": 12, "سعر البيع المباشر (كل الفروع)": 18 },
    ];
    downloadXlsx({ file: "قالب-السوبرماركت.xlsx", sheet: "الأصناف", headers: H, rows: ex, textCols: ["الكود", "الباركود"], lists: dd });
  };
  const download = (withData: boolean) => {
    const data = withData && items.length ? items.map((i) => {
      const o: Record<string, unknown> = { "الكود": i.code ?? "", "الاسم": i.name, "البراند": ARM[i.arm] ?? i.arm, "القسم": i.group ?? "", "القسم الفرعي": i.family ?? "", "الوحدة": i.unit ?? "",
        "بيتباع بـ": SOLD[i.sold_by ?? ""] ?? "", "النوع": KIND[i.kind ?? "product"] ?? "منتج", "الباركود": i.barcodes, "كود الميزان": i.scale_plu ?? "", "التكلفة": i.cost ?? "", "الصلاحية (يوم)": i.shelf_days ?? "", "شغال": i.active ? "أيوه" : "لا",
        "الماركة (المُصنّع)": i.maker ?? "", "الحجم / العبوة": i.size ?? "", "حد إعادة الطلب": i.reorder_min ?? "", "كمية الطلب": i.reorder_qty ?? "",
        "سعر البيع المباشر (كل الفروع)": "", "سعر التطبيق (كل الفروع)": "" };
      for (const l of locs) { o[`مباشر: ${l.name}`] = i.prices[l.id]?.direct ?? ""; o[`تطبيق: ${l.name}`] = i.prices[l.id]?.app ?? ""; }
      return o;
    }) : [
      { "الكود": "M-001", "الاسم": "زيت عباد الشمس 1 لتر", "البراند": "ماركت", "القسم": "البقالة", "القسم الفرعي": "زيوت وسمن", "الوحدة": "قطعة", "بيتباع بـ": "قطعة", "الباركود": "6221234567890", "شغال": "أيوه", "سعر البيع المباشر (كل الفروع)": 95, "سعر التطبيق (كل الفروع)": 99 },
      { "الكود": "R-010", "الاسم": "صدور فراخ متبلة", "البراند": "روستوز", "القسم": "الدواجن", "القسم الفرعي": "صدور", "الوحدة": "كجم", "بيتباع بـ": "وزن", "كود الميزان": "00123", "الصلاحية (يوم)": 4, "شغال": "أيوه", "سعر البيع المباشر (كل الفروع)": 260, "سعر التطبيق (كل الفروع)": 270 },
    ];
    downloadXlsx({ file: withData ? "أصناف-باي-رسلان.xlsx" : "قالب-الأصناف.xlsx", sheet: "الأصناف", headers, rows: data, textCols: ["الباركود", "كود الميزان", "الكود"], lists: dd });
  };

  const read = async (f: File | undefined) => {
    setErr(null); setRes(null); setRows(null);
    if (!f) return;
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const sh = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sh, { defval: "" });
      const hdr = ((XLSX.utils.sheet_to_json<unknown[]>(sh, { header: 1 })[0] ?? []) as unknown[]).map((h) => String(h ?? "").trim()).filter(Boolean);
      const byName = new Map(locs.map((l) => [l.name.trim(), l.id]));
      const all = raw.map((r) => {
        const o: Record<string, unknown> = {};
        const prices: Record<string, Record<string, string>> = {};
        for (const [h, v] of Object.entries(r)) {
          const key = ALIAS[h.trim()] ?? h.trim();
          const c = COLS.find((x) => x[0] === key);
          // الباركود لو الإكسل حوّله رقم: نرجّعه نص من غير كسور ولا E+
          const val = typeof v === "string" ? v.trim() : typeof v === "number" && /باركود/.test(key) ? BigInt(Math.round(v)).toString() : v;
          if (c) o[c[1]] = c[1] === "active" ? !/^(لا|no|0|false|متوقف)$/i.test(String(val)) : String(val ?? "");
          const m = key.match(/^(مباشر|تطبيق)\s*:\s*(.+)$/);
          if (m && String(val) !== "") { const id = byName.get(m[2].trim()); if (id) (prices[id] ??= {})[m[1] === "مباشر" ? "direct" : "app"] = String(val); }
          const st = key.match(/^رصيد\s*:\s*(.+)$/);
          if (st && String(val) !== "") { const id = byName.get(st[1].trim()); if (id) ((o.stock ??= {}) as Record<string, number>)[id] = Number(val); }
        }
        if (Object.keys(prices).length) o.prices = prices;
        if (o.kind) { const k = Object.entries(KIND).find(([, l]) => l === String(o.kind).trim())?.[0]; o.kind = k ?? (Object.keys(KIND).includes(String(o.kind)) ? o.kind : "product"); }
        return o;
      });
      const src: number[] = []; const out = all.filter((o, i) => { const ok = String(o.name ?? "").trim() !== ""; if (ok) src.push(i); return ok; });
      if (!out.length) throw new Error("لا توجد صفوف فيها اسم صنف — تأكد أن أول سطر هو عناوين الأعمدة مثل القالب");
      // مراجعة قبل الرفع: باركود متكرر في الملف أو رقمه غلط
      const seen = new Map<string, string>(); const w: string[] = [];
      for (const o of out) for (const b of String(o.barcodes ?? "").split(/[,،;\s]+/).filter(Boolean)) {
        if (seen.has(b)) w.push(`الباركود ${b} متكرر: "${seen.get(b)}" و"${o.name}"`); else seen.set(b, String(o.name));
        if (/^\d{13}$/.test(b)) { const d = b.split("").map(Number); const c = (10 - (d.slice(0, 12).reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0) % 10)) % 10; if (c !== d[12]) w.push(`الباركود ${b} ("${o.name}") رقمه الأخير غير صحيح — تأكد منه`); }
        else if (/^\d+$/.test(b) && ![8, 12, 13, 14].includes(b.length)) w.push(`الباركود ${b} ("${o.name}") طوله ${b.length} رقم — غالبًا الإكسل شال أصفار من أوله`);
      }
      setWarn(w);
      // الكود: إجباري لأصناف الماركت، ومينفعش يتكرر في الملف — عليه بتترتبط صورة الصنف
      // غلط في سطر مايوقفش الملف كله: السطر ده بس مش بيترفع، وسببه بيتكتب جنبه في الشيت
      const pre = new Map<number, Issue>(); const codes = new Map<string, number>();
      const flag = (k: number, err: string, fix: string) => { if (!pre.has(k)) pre.set(k, { err, fix }); };
      out.forEach((o, k) => {
        const c = String(o.code ?? "").trim(); const arm = String(o.arm ?? "").trim();
        if (["زيت عباد الشمس 1 لتر", "طماطم (سايب)", "صدور فراخ متبلة"].includes(String(o.name).trim()) && ["1001", "1002", "M-001", "R-010"].includes(c))
          flag(k, "هذا سطر المثال الموجود في النموذج", "امسح السطر ده من الملف");
        if (String(o.supplier ?? "").trim() === "اسم المورد") flag(k, "المورد مكتوب «اسم المورد»", "اكتب اسم المورد الحقيقي");
        if (!c) { if (!arm || /ماركت|market/i.test(arm)) flag(k, "صنف سوبر ماركت من غير كود", "اكتب كوداً (أي رقم غير مكرر)"); return; }
        if (codes.has(c)) { const j = codes.get(c)!; flag(k, `الكود ${c} متكرر في الملف (سطر ${src[j] + 2})`, "غيّر الكود في واحد من السطرين"); flag(j, `الكود ${c} متكرر في الملف (سطر ${src[k] + 2})`, "غيّر الكود في واحد من السطرين"); }
        else codes.set(c, k);
      });
      setBlock(pre.size ? [`${pre.size} سطر بها أخطاء لن تُرفع، والباقي سيُرفع عادي — بعد الرفع نزّل الشيت وستجد بجانب كل سطر سببه واقتراح التعديل`] : []);
      setSheet({ headers: hdr, raw, src, pre }); setRowErr(null);
      setRows(out); setFname(f.name);
    } catch (e) { setErr((e as Error).message); }
  };

  // نفس الشيت اللي اترفع + 3 أعمدة: الحالة، سبب الخطأ، اقتراح التعديل (السطور الغلط بس لو onlyBad)
  const downloadChecked = (onlyBad: boolean) => {
    if (!sheet || !rowErr) return;
    const byRaw = new Map<number, Issue>(); for (const [k, v] of rowErr) byRaw.set(sheet.src[k], v);
    const txt = (h: string, v: unknown) => (typeof v === "number" && /باركود|الكود|كود الميزان/.test(h) ? BigInt(Math.round(v)).toString() : v);
    const out = sheet.raw.map((r, i) => ({ r, i })).filter(({ r, i }) => (onlyBad ? byRaw.has(i) : String(Object.values(r).join("")).trim() !== "")).map(({ r, i }) => {
      const o: Record<string, unknown> = {}; for (const h of sheet.headers) o[h] = txt(h, r[h]);
      const e = byRaw.get(i);
      o["الحالة"] = e ? "❌ ماترفعش" : String(r["الاسم"] ?? "").trim() ? "✓ اترفع" : "";
      o["سبب الخطأ"] = e?.err ?? ""; o["اقتراح التعديل"] = e?.fix ?? "";
      return o;
    });
    downloadXlsx({ file: `${fname.replace(/\.[^.]+$/, "")}-${onlyBad ? "الأخطاء" : "بعد-الرفع"}.xlsx`, sheet: "الأصناف", headers: [...sheet.headers, "الحالة", "سبب الخطأ", "اقتراح التعديل"], rows: out, textCols: ["الكود", "الباركود", "كود الميزان"], lists: dd });
  };

  const upload = async () => {
    if (!rows || !sheet) return;
    setBusy(true); setErr(null);
    const send = rows.map((r, k) => ({ r, k })).filter((x) => !sheet.pre.has(x.k));
    const { data, error } = await supabaseBrowser().rpc("items_import", { p_rows: send.map((x) => x.r), p_hide_demo: hideDemo, p_update: upd });
    setBusy(false);
    if (error) return setErr(error.message.replace(/^.*?ERROR:\s*/, ""));
    const d = data as Res;
    // رقم السطر اللي راجع = ترتيبه في اللي اتبعت + 1 → نرجّعه لسطره في الشيت الأصلي
    const m = new Map(sheet.pre);
    for (const e of d.errors) { const x = send[e.row - 2]; if (x) m.set(x.k, { err: e.error, fix: suggest(e.error) }); }
    d.errors = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ row: sheet.src[k] + 2, name: String(rows[k].name ?? ""), error: v.err }));
    setRowErr(m); setRes(d); setRows(null);
  };

  return (
    <>
      <div className="card">
        <h2>١. نزّل الملف</h2>
        <div className="row">
          <button className="btn pri" onClick={() => download(true)}>⬇ نزّل الأصناف الموجودة (عدّل عليها)</button>
          <button className="btn" onClick={() => download(false)}>⬇ قالب فارغ بمثال</button>
          <button className="btn" onClick={market}>⬇ قالب السوبرماركت (بالباركود)</button>
          <button className="btn" onClick={raws}>⬇ قالب الخامات (الداخلة للمصنع)</button>
        </div>
        <div className="muted" style={{ marginTop: 6 }}>القسم والقسم الفرعي والمورد والبراند والوحدة و«يُباع بـ» و«فعّال» أصبحت قوائم تختار منها في الإكسل — لا تُكتب يدوياً، حتى يقرأ النظام كل صنف ويضعه في مكانه. إذا احتجت قسماً أو مورداً جديداً أضفه في النظام أولاً ونزّل الملف مرة أخرى.</div>
        <div className="muted" style={{ marginTop: 6 }}>
          السوبرماركت: عمود «الكود» إجباري — أي رقم بشرط ألا يتكرر، وعليه تُربط صورة الصنف (اسم الصورة = الكود). الباركود اختياري: امسح باركود كل منتج في عمود الباركود (الإسكانر يكتب في الخانة مباشرة). الصنف الذي يُباع بالقطعة وليس له باركود يعمل له النظام باركوداً داخلياً (يبدأ بـ 20) تطبعه من الملصقات، والسائب بالوزن يُباع بكود الميزان.
          إذا رفعت نفس الباركود مرة أخرى يُعدَّل الصنف ولا يتكرر، والباركود المسجّل على صنف آخر يظهر كخطأ ولا يُنقل. "رصيد: الفرع" يضبط رصيد أول المدة (يحتاج صلاحية التسويات).
          كل صنف في سطر. الكود اختياري لكنه يجعل التعديل أدق. البراند: روستوز / ماركت / تودزي. يُباع بـ: وزن / قطعة / علبة. أكثر من باركود: افصل بينها بفاصلة.
          السعر في عمود "كل الفروع" يُطبَّق على كل الفروع، وأعمدة "مباشر: الفرع" و"تطبيق: الفرع" إذا كان سعر فرع مختلفاً. الأقسام غير الموجودة تُنشأ تلقائياً، وإذا كتبت القسم الفرعي فقط يذهب للقسم الفرعي الذي بنفس الاسم.
        </div>
      </div>
      <div className="card">
        <h2>📷 صور المنتجات بالجملة</h2>
        <div className="muted">اختر كل الصور مرة واحدة — اسم كل صورة يجب أن يكون <b>الباركود</b> الخاص بالصنف، أو كود الصنف، أو كود الميزان (PLU)، مثلاً <span dir="ltr">6221234567890.jpg</span>. الصورة تظهر في التطبيق فوراً.</div>
        <label className="btn pri" style={{ marginTop: 8, display: "inline-grid", placeItems: "center", cursor: "pointer" }}>اختار الصور<input type="file" accept="image/*" multiple hidden onChange={(e) => bulkImages(e.target.files)} /></label>
        <button className="btn" style={{ marginTop: 8, marginInlineStart: 8 }} onClick={fixAll}>⤢ ظبّط مقاس كل الصور الموجودة ({items.filter((i) => i.photo).length})</button>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>أي صورة تُرفع تُضبط تلقائياً: تُزال الحواف البيضاء الزائدة، ويوضع المنتج في منتصف مربع أبيض بهامش ثابت، حتى تظهر كل المنتجات بنفس الحجم في التطبيق. الخلفية نفسها لا تُزال.</div>
        {imgMsg && <div className="okmsg" style={{ marginTop: 8 }}>{imgMsg}</div>}
      </div>
      <div className="card">
        <h2>٢. ارفعه</h2>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => read(e.target.files?.[0])} />
        {rows && (
          <div style={{ marginTop: 10 }}>
            <b>{fname}: {rows.length} صنف جاهز</b>
            <div className="muted" style={{ maxHeight: 160, overflow: "auto" }}>{rows.slice(0, 30).map((r, i) => <div key={i}>{String(r.name)} {r.price_direct ? `· ${r.price_direct} ج` : ""}</div>)}{rows.length > 30 ? "…" : ""}</div>
            {!!warn.length && <div className="badmsg" style={{ marginTop: 8, maxHeight: 160, overflow: "auto" }}><b>راجع قبل الرفع:</b>{warn.map((x, i) => <div key={i}>{x}</div>)}</div>}
            <label className="row" style={{ gap: 6, margin: "8px 0" }}><input type="checkbox" checked={upd} onChange={(e) => setUpd(e.target.checked)} style={{ width: 20, height: 20 }} /> حدّث أيضاً الأصناف التي ليس لها كود في الشيت (السطر الذي فيه <b>كود موجود</b> يحدّث بيانات الصنف وسعره تلقائياً دائماً؛ والسطر الذي بدون كود وباركوده أو اسمه موجود يُرفض إلا إذا علّمت هنا)</label>
            <label className="row" style={{ gap: 6, margin: "8px 0" }}><input type="checkbox" checked={hideDemo} onChange={(e) => setHideDemo(e.target.checked)} style={{ width: 20, height: 20 }} /> أوقف الأصناف التجريبية (تختفي من التطبيق والكاشير، ولا تُحذف)</label>
            {!!block.length && <div className="badmsg" style={{ marginTop: 8, maxHeight: 160, overflow: "auto" }}>{block.map((x, i) => <div key={i}>{x}</div>)}{[...(sheet?.pre.entries() ?? [])].slice(0, 30).map(([k, v]) => <div key={k}>سطر {(sheet?.src[k] ?? 0) + 2} ({String(rows[k]?.name ?? "")}): {v.err} ← {v.fix}</div>)}</div>}
            <button className="btn pri" onClick={upload} disabled={busy || rows.length === (sheet?.pre.size ?? 0)}>{busy ? "بيترفع…" : `ارفع ${rows.length - (sheet?.pre.size ?? 0)} صنف`}</button>
          </div>
        )}
        {err && <div className="badmsg" style={{ marginTop: 8 }}>{err}</div>}
        {res && (
          <div className="okmsg" style={{ marginTop: 8 }}>
            تمت إضافة {res.added} · تم تعديل {res.updated} · أسعار {res.prices}{res.internal ? ` · باركود داخلي لـ ${res.internal} صنف` : ""}{res.stock ? ` · رصيد ${res.stock}` : ""}{res.hidden_demo ? ` · تم إيقاف ${res.hidden_demo} صنف تجريبي` : ""}
            {!!res.internal && <div><a href="/items/labels">اطبع ملصقات الباركود الداخلي ←</a></div>}
            {res.prices_skipped && <div>لم تُسجَّل الأسعار — تحتاج صلاحية الأسعار.</div>}
          </div>
        )}
        {!!res?.errors.length && <div className="badmsg" style={{ marginTop: 8 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><b>{res.errors.length} سطر لم يُرفع — تم رفع الباقي</b><button className="btn" onClick={() => downloadChecked(false)}>⬇ نزّل الشيت وجنب كل سطر سبب الخطأ</button><button className="btn" onClick={() => downloadChecked(true)}>⬇ السطور الخاطئة فقط</button></div>
          <div style={{ maxHeight: 220, overflow: "auto" }}>{res.errors.map((e) => <div key={e.row}>سطر {e.row} ({e.name || "من غير اسم"}): {e.error}</div>)}</div></div>}
      </div>
    </>
  );
}
