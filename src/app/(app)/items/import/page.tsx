import { fetchAll } from "@/lib/fetchAll";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Importer from "./Importer";

export default async function ItemsImport() {
  const me = await getMe();
  if (!canSee(me, "items.edit")) redirect("/items");
  const sb = await supabaseServer();
  const [{ data: items }, { data: fams }, { data: bcs }, { data: prices }, { data: locs }, { data: sups }] = await Promise.all([
    fetchAll((a, b) => sb.from("items").select("id,code,name,arm,unit,sold_by,kind,scale_plu,cost,shelf_days,active,family_id,tags,maker,size,reorder_min,reorder_qty,photo").order("id").range(a, b)),
    sb.from("families").select("id,name,parent_id"),
    sb.from("item_barcodes").select("code,item_id"),
    sb.from("prices").select("item_id,location_id,channel,price"),
    sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop"]).order("sort"),
    sb.from("suppliers").select("name").order("name"),
  ]);
  const F = new Map<number, { id: number; name: string; parent_id: number | null }>((fams ?? []).map((f) => [f.id as number, f as { id: number; name: string; parent_id: number | null }]));
  const rows = (items ?? []).filter((i) => !((i.tags as string[] | null) ?? []).includes("demo")).map((i) => {
    const f = i.family_id ? F.get(i.family_id as number) : undefined;
    const g = f?.parent_id ? F.get(f.parent_id) : undefined;
    const pr: Record<string, Record<string, number>> = {};
    for (const p of (prices ?? []).filter((p) => p.item_id === i.id)) (pr[p.location_id as string] ??= {})[p.channel as string] = Number(p.price);
    return {
      id: i.id as number, photo: (i.photo as string | null) ?? null, code: i.code as string | null, name: i.name as string, arm: i.arm as string, unit: i.unit as string | null, sold_by: i.sold_by as string | null, kind: i.kind as string | null,
      scale_plu: i.scale_plu as string | null, cost: i.cost as number | null, shelf_days: i.shelf_days as number | null, active: !!i.active,
      family: g ? (f?.name ?? null) : (f?.name ?? null), group: g?.name ?? null,
      barcodes: (bcs ?? []).filter((b) => b.item_id === i.id).map((b) => b.code as string).join(", "), prices: pr, maker: i.maker ?? null, size: i.size ?? null, reorder_min: i.reorder_min ?? null, reorder_qty: i.reorder_qty ?? null,
    };
  });
  return (
    <>
      <div className="top"><h1>رفع الأصناف والأسعار من ملف</h1></div>
      <Importer items={rows} locs={(locs ?? []) as { id: string; name: string }[]} lists={{
        groups: (fams ?? []).filter((f) => !f.parent_id).map((f) => f.name as string),
        families: (fams ?? []).filter((f) => f.parent_id).map((f) => f.name as string),
        suppliers: (sups ?? []).map((x) => x.name as string),
      }} />
    </>
  );
}
