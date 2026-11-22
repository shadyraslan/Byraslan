"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { dbMsg, type Result } from "@/lib/scan";

export type PosLine = { item_id: number; item_name: string; unit: string; box_sn: number | null; qty: number; unit_price: number };
export type Receipt = { sale_no: number; total: number; change: number; lines: PosLine[] };

const validMoney = (value: number) =>
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 9_999_999_999.99 &&
  Math.abs(value - Math.round(value * 100) / 100) < 0.00000001;

export async function openShift(
  _: { ok: false; error: string } | { ok: true } | null,
  fd: FormData
): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getMe();
  if (!can(me, "pos.sell")) return { ok: false, error: "ليس لديك صلاحية فتح وردية" };
  const loc = String(fd.get("loc") ?? "");
  const cash = Number(fd.get("cash") ?? 0);
  if (!loc) return { ok: false, error: "اختار الفرع" };
  if (!validMoney(cash)) return { ok: false, error: "رصيد بداية الوردية غير صحيح" };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("pos_open_shift", { p_loc: loc, p_cash: cash });
  if (error) return { ok: false, error: dbMsg(error.message) };
  revalidatePath("/pos");
  redirect("/pos");
}

export async function posLookup(loc: string, code: string): Promise<Result<{ line: PosLine }>> {
  const me = await getMe();
  if (!can(me, "pos.sell")) return { ok: false, error: "ليس لديك صلاحية" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("pos_lookup", { p_loc: loc, p_code: code });
  if (error) return { ok: false, error: dbMsg(error.message) };
  const r = (Array.isArray(data) ? data[0] : data) as PosLine | undefined;
  if (!r) return { ok: false, error: "الكود ده مش متسجّل" };
  return { ok: true, line: { ...r, qty: Number(r.qty), unit_price: Number(r.unit_price), box_sn: r.box_sn ? Number(r.box_sn) : null, item_id: Number(r.item_id) } };
}

export async function posSale(shift: number, lines: PosLine[], discount: number, cash: number, card: number, requestKey: string): Promise<Result<{ r: Receipt }>> {
  const me = await getMe();
  if (!can(me, "pos.sell")) throw new Error("ليس لديك صلاحية البيع");
  if (!Number.isSafeInteger(shift) || shift <= 0) return { ok: false, error: "الوردية غير صحيحة" };
  if (!Array.isArray(lines) || lines.length === 0) return { ok: false, error: "اختار منتجات على الأقل" };
  if (!validMoney(discount) || !validMoney(cash) || !validMoney(card)) return { ok: false, error: "راجع قيم الخصم والمدفوع" };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey)) return { ok: false, error: "معرّف العملية غير صحيح" };
  const seenBoxes = new Set<number>();
  const payload: ({ box_sn: number } | { item_id: number; qty: number })[] = [];
  for (const line of lines) {
    if (!line || typeof line !== "object") return { ok: false, error: "سطر الفاتورة غير صحيح" };
    if (line.box_sn != null) {
      if (!Number.isSafeInteger(line.box_sn) || line.box_sn <= 0 || seenBoxes.has(line.box_sn)) return { ok: false, error: "العلبة غير صحيحة أو مكررة" };
      seenBoxes.add(line.box_sn);
      payload.push({ box_sn: line.box_sn });
    } else {
      if (!Number.isSafeInteger(line.item_id) || line.item_id <= 0 || !Number.isFinite(line.qty) || line.qty <= 0) return { ok: false, error: "راجع الصنف والكمية" };
      payload.push({ item_id: line.item_id, qty: line.qty });
    }
  }
  if (discount > 0 && !can(me, "pos.discount")) return { ok: false, error: "الخصم محتاج صلاحية" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("pos_sale", { p_shift: shift, p_lines: payload, p_discount: discount, p_cash: cash, p_card: card, p_idempotency_key: requestKey });
  if (error) return { ok: false, error: dbMsg(error.message) };
  const r = (Array.isArray(data) ? data[0] : data) as { sale_id: number; sale_no: number; total: number; change: number } | undefined;
  if (!r) return { ok: false, error: "تعذر تأكيد نتيجة البيع" };
  const { data: rows, error: linesError } = await sb
    .from("sale_lines")
    .select("item_id,box_sn,qty,unit_price,items(name,unit)")
    .eq("sale_id", r.sale_id)
    .order("line");
  if (linesError) return { ok: false, error: dbMsg(linesError.message) };
  const saleLines = (rows ?? []) as unknown as {
    item_id: number;
    box_sn: number | null;
    qty: number;
    unit_price: number;
    items: { name: string; unit: string } | null;
  }[];
  if (saleLines.length !== lines.length) return { ok: false, error: "تعذر تحميل تفاصيل الفاتورة المحفوظة" };
  const receiptLines = saleLines.map((line) => ({
    item_id: Number(line.item_id),
    item_name: line.items?.name ?? "",
    unit: line.items?.unit ?? "",
    box_sn: line.box_sn == null ? null : Number(line.box_sn),
    qty: Number(line.qty),
    unit_price: Number(line.unit_price),
  }));
  revalidatePath("/stock");
  return { ok: true, r: { sale_no: Number(r.sale_no), total: Number(r.total), change: Number(r.change), lines: receiptLines } };
}

export async function closeShift(shift: number, counted: number): Promise<Result<{ diff: number }>> {
  const me = await getMe();
  if (!can(me, "pos.sell") && !can(me, "pos.shift")) throw new Error("ليس لديك صلاحية إغلاق وردية");
  if (!Number.isSafeInteger(shift) || shift <= 0 || !validMoney(counted)) return { ok: false, error: "بيانات إغلاق الوردية غير صحيحة" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("pos_close_shift", { p_shift: shift, p_counted: counted });
  if (error) return { ok: false, error: dbMsg(error.message) };
  revalidatePath("/pos");
  return { ok: true, diff: Number(data) };
}
