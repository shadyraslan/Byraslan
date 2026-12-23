import { getMe, can, canSee } from "@/lib/perms";
import { supabaseServer } from "@/lib/supabase/server";
import Cold from "./Cold";

export const metadata = { title: "الثلاجات والفريزرات" };

export default async function Page() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data: locs } = await sb.from("locations").select("id,name,type").eq("active", true).in("type", ["dark", "shop", "branch", "factory"]).order("sort");
  return <Cold locs={(locs ?? []) as { id: string; name: string }[]} manage={can(me, "cold.units")} count={can(me, "stock.count") || can(me, "cold.units")} see={canSee(me, "stock.view") || can(me, "cold.units")} />;
}
