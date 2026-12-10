import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Putaway, { type Box, type Store, type Log, type Waste } from "./Putaway";

/** قسم التسكين (تابلت): العلب اللي اتغلّفت → مخازن المصنع والثلاجات، وتحت التشغيل والهالك من الأقسام بالوزن */
export default async function StorePage() {
  const me = await getMe();
  if (!me || !(me.isOwner || ["stock.putaway", "stock.edit", "prod.pack"].some((p) => canSee(me, p)))) redirect("/dashboard");
  const sb = await supabaseServer();
  const [{ data: q }, { data: st }, { data: secs }, { data: its }, { data: log }, { data: wp }] = await Promise.all([
    sb.rpc("putaway_queue"),
    sb.rpc("factory_stores"),
    sb.from("locations").select("id,name").eq("type", "section").eq("active", true).neq("id", "f-store").order("sort"),
    sb.from("items").select("id,name,unit,kind").eq("active", true).is("deleted_at", null).neq("arm", "market").in("kind", ["product", "raw", "mix"]).order("name"),
    sb.rpc("putaway_log", { p_limit: 80 }),
    sb.rpc("putaway_waste_pending"),
  ]);
  const stores = ((st ?? []) as (Store & { active: boolean; type: string })[]).filter((s) => s.active && s.id !== "main");
  return (
    <Putaway boxes={(q ?? []) as Box[]} stores={stores} sections={(secs ?? []) as { id: string; name: string }[]}
      items={(its ?? []) as { id: number; name: string; unit: string; kind: string }[]} log={(log ?? []) as Log[]} waste={(wp ?? []) as Waste[]} />
  );
}
