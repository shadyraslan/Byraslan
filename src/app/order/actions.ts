"use server";
import { deny } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";
import { dbMsg, type Result } from "@/lib/scan";

export type Menu = { item_id: number; name: string; unit: string; sold_by: string; price: number; family: string | null; available: number };

export async function getMenu(loc: string): Promise<Menu[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("public_menu", { p_loc: loc });
  return ((data ?? []) as Menu[]).map((m) => ({ ...m, price: Number(m.price), available: Number(m.available) }));
}

export async function placeOrder(o: { district: number; phone: string; name: string; address: string; note: string; pay: string; channel: string; lines: { item_id: number; qty: number; note?: string }[] }): Promise<Result<{ no: number; token: string; total: number }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("place_order_d", { p_district: o.district, p_phone: o.phone, p_name: o.name, p_address: o.address, p_note: o.note, p_pay: o.pay, p_lines: o.lines, p_channel: o.channel });
  if (error) return { ok: false, error: dbMsg(error.message) };
  const r = (Array.isArray(data) ? data[0] : data) as { order_no: number; token: string; est_total: number };
  return { ok: true, no: Number(r.order_no), token: r.token, total: Number(r.est_total) };
}

// الموظف: طلب واتساب/تليفون (بيتسجّل باسمه)
export async function staffPlace(o: { district: number; phone: string; name: string; address: string; note: string; pay: string; channel: string; lines: { item_id: number; qty: number; note?: string }[] }): Promise<Result<{ no: number; token: string; total: number }>> {
  { const g = await deny("cs.agent", "orders.handle"); if (g) return g; }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("cs_place_order", { p_district: o.district, p_phone: o.phone, p_name: o.name, p_address: o.address, p_note: o.note, p_pay: o.pay, p_lines: o.lines, p_channel: o.channel });
  if (error) return { ok: false, error: dbMsg(error.message) };
  const r = data as { no: number; token: string; total: number };
  return { ok: true, no: Number(r.no), token: r.token, total: Number(r.total) };
}
/** بعد ما خدمة العملاء تسجّل الطلب: خصم على أصناف (سعر الوحدة الجديد)، خصم على الفاتورة، إلغاء التوصيل — بنفس حدود الفرع */
export async function staffAdjust(o: { no: number; prices: { item_id: number; price: number }[]; discount: number; why: string; waive: boolean }): Promise<Result<object>> {
  { const g = await deny("cs.agent", "orders.handle"); if (g) return g; }
  const sb = await supabaseServer();
  const { data: ord } = await sb.from("online_orders").select("id,branch_discount").eq("no", o.no).maybeSingle();
  if (!ord) return { ok: false, error: "الطلب غير موجود" };
  if (o.prices.length) {
    const { data: L } = await sb.from("online_order_lines").select("line,item_id").eq("order_id", ord.id);
    for (const p of o.prices) {
      const l = (L ?? []).find((x) => Number(x.item_id) === p.item_id);
      if (!l) continue;
      const { error } = await sb.rpc("order_line_price", { p_order: ord.id, p_line: l.line, p_price: p.price, p_note: null });
      if (error) return { ok: false, error: dbMsg(error.message) };
    }
  }
  if (o.discount > 0 || o.waive) {
    const { error } = await sb.rpc("order_adjust", { p_id: ord.id, p_discount: o.discount > 0 ? o.discount : Number(ord.branch_discount || 0), p_note: o.why, p_waive_fee: o.waive, p_rider_note: "" });
    if (error) return { ok: false, error: dbMsg(error.message) };
  }
  return { ok: true };
}
export async function makeCart(o: { district: number; lines: { item_id: number; qty: number; note?: string }[]; phone: string; name: string; address: string }): Promise<Result<{ id: string }>> {
  { const g = await deny("cs.agent", "orders.handle"); if (g) return g; }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("cs_make_cart", { p_district: o.district, p_items: o.lines, p_phone: o.phone, p_name: o.name, p_address: o.address });
  if (error) return { ok: false, error: dbMsg(error.message) };
  return { ok: true, id: String(data) };
}

// ===== الحجوزات =====
export type Slot = { slot: string; at: string; ok: boolean; full: boolean };
export async function getSlots(district: number, date: string): Promise<Slot[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("booking_slots", { p_district: district, p_date: date });
  return (data ?? []) as Slot[];
}
export async function bookOrder(o: { district: number; phone: string; name: string; address: string; note: string; pay: string; channel: string; lines: { item_id: number; qty: number; note?: string }[]; date: string; slot: string }): Promise<Result<{ no: number; token: string; total: number }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("book_order", { p_district: o.district, p_phone: o.phone, p_name: o.name, p_address: o.address, p_note: o.note, p_pay: o.pay, p_lines: o.lines, p_channel: o.channel, p_date: o.date, p_slot: o.slot });
  if (error) return { ok: false, error: dbMsg(error.message) };
  const r = data as { no: number; token: string; total: number };
  return { ok: true, no: Number(r.no), token: r.token, total: Number(r.total) };
}
export async function editBooking(o: { token: string; lines?: { item_id: number; qty: number }[] | null; date?: string | null; slot?: string | null; address?: string | null; note?: string | null; cancel?: boolean; reason?: string | null }): Promise<Result<{ total?: number }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("booking_edit", { p_token: o.token, p_lines: o.lines ?? null, p_date: o.date ?? null, p_slot: o.slot ?? null, p_address: o.address ?? null, p_note: o.note ?? null, p_cancel: !!o.cancel, p_reason: o.reason ?? null });
  if (error) return { ok: false, error: dbMsg(error.message) };
  return { ok: true, total: Number((data as { total?: number })?.total ?? 0) };
}

/** دبوس العنوان بعد الطلب (من الموبايل أو لينك لوكيشن الواتساب) */
// الدور والشقة والعلامة المميزة — بعد ما الطلب يتعمل (بالتوكن)
export async function setAddrParts(token: string, a: { floor?: string; apt?: string; landmark?: string; address?: string }): Promise<void> {
  if (!a.floor && !a.apt && !a.landmark && !a.address) return;
  const sb = await supabaseServer();
  await sb.rpc("order_address_set", { p_token: token, p_floor: a.floor ?? "", p_apt: a.apt ?? "", p_landmark: a.landmark ?? "", p_address: a.address ?? null });
}
export async function setPin(token: string, lat: number, lng: number): Promise<{ km: number | null; far: boolean } | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("order_set_pin", { p_token: token, p_lat: lat, p_lng: lng });
  return (data as { km: number | null; far: boolean }) ?? null;
}
