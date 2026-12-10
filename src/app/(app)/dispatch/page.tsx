import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee, scopeLocs } from "@/lib/perms";
import MarketDispatch from "./MarketDispatch";

export default async function DispatchPage() {
  const me = await getMe();
  if (!canSee(me, "orders.dispatch") && !canSee(me, "orders.handle")) redirect("/dashboard");
  const sb = await supabaseServer();
  const { data: locs } = await scopeLocs(sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop"]).order("sort"), me);
  return <MarketDispatch locs={locs ?? []} home={me?.home ?? null} />;
}
