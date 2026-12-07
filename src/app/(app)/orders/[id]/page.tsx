import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { can,getMe, canSee } from "@/lib/perms";
import OrderDesk from "./OrderDesk";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  { const me_ = await getMe(); if (!(canSee(me_, "orders.handle") || canSee(me_, "cs.agent"))) redirect("/dashboard"); }
  const id = Number((await params).id);
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("online_orders").select("*,customers(name,phone,area),locations(name),online_order_lines(line,item_id,gift,qty,unit_price,prepared,sub_status,note,picked,recv_at,items!online_order_lines_item_id_fkey(name,unit,arm)),online_order_boxes(box_sn,line,qty,removed)").eq("id", id).single();
  if (!data) notFound();
  const o = data as unknown as {
    id: number; no: number; status: string; address: string | null; note: string | null; pay_method: string; est_total: number; total: number | null; delivery_fee: number; discount: number; promo_code: string | null; driver: string | null; cancel_reason: string | null; created_at: string; token: string; channel: string;
    location_id: string; customer_id: number; fee_orig: number | null; branch_discount: number; branch_discount_note: string | null; rider_note: string | null; rider_id: number | null; tudzi_state?: string | null; tudzi_courier?: { courier?: { name?: string; phone?: string; plate?: string; vehicle?: string } } | null; tudzi_track?: string | null; tudzi_error?: string | null; floor: string | null; apt: string | null; landmark: string | null;
    customers: { name: string; phone: string; area: string | null } | null; locations: { name: string } | null;
    online_order_lines: { line: number; item_id: number; gift?: boolean; qty: number; unit_price: number; prepared: number; note?: string | null; picked?: number | null; recv_at?: string | null; items: { name: string; unit: string; arm?: string } | null }[];
    online_order_boxes: { box_sn: number; line: number; qty: number; removed: boolean }[];
  };
  return <OrderDesk o={{ ...o, online_order_lines: o.online_order_lines.sort((a, b) => a.line - b.line), online_order_boxes: o.online_order_boxes.filter((b) => !b.removed) }} canCancel={can(me, "orders.cancel")} />;
}
