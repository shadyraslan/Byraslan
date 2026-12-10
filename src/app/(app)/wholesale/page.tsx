import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee, can } from "@/lib/perms";
import Wholesale, { type Cust, type Order, type Prod } from "./Wholesale";

/** طلبيات الجملة: عملاء الجملة وطلبياتهم بميعاد تسليم — المتأكد بيدخل خطة الإنتاج، والتسليم بيسحب العلب من مخازن المصنع */
export default async function WholesalePage() {
  const me = await getMe();
  if (!me || !(me.isOwner || canSee(me, "wholesale.orders") || canSee(me, "prod.orders"))) redirect("/dashboard");
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [{ data: cs }, { data: os }, { data: ps }] = await Promise.all([
    sb.from("wholesale_customers").select("id,name,phone,address,note,active").order("name"),
    sb.from("wholesale_orders").select("id,no,customer_id,deliver_on,status,note,total,created_at,delivered_at,wholesale_lines(item_id,qty,price)").or(`status.in.(draft,confirmed),created_at.gte.${since}`).order("deliver_on").order("no"),
    sb.from("items").select("id,name,unit,sold_by").eq("kind", "product").neq("arm", "market").eq("active", true).is("deleted_at", null).order("name"),
  ]);
  // الجاهز في مخازن المصنع لكل صنف (علب)
  const { data: locs } = await sb.from("locations").select("id,parent,type");
  const fac = new Set((locs ?? []).filter((l) => l.id === "factory" || (l.parent === "factory" && l.type !== "section")).map((l) => l.id as string));
  const { data: ready } = await sb.from("boxes").select("item_id,weight,location_id").eq("status", "stock").in("location_id", [...fac]).limit(20000);
  const have: Record<number, number> = {};
  for (const b of ready ?? []) if (fac.has(b.location_id as string)) have[Number(b.item_id)] = (have[Number(b.item_id)] ?? 0) + Number(b.weight);
  return <Wholesale custs={(cs ?? []) as Cust[]} orders={(os ?? []) as unknown as Order[]} prods={(ps ?? []) as Prod[]} have={have} edit={me.isOwner || can(me, "wholesale.orders")} />;
}
