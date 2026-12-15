import { redirect } from "next/navigation";
import { getMe, can, canSee } from "@/lib/perms";
import BoxLookup from "./BoxLookup";

export default async function Boxes({ searchParams }: { searchParams: Promise<{ sn?: string }> }) {
  const { sn } = await searchParams;
  const me = await getMe();
  if (!canSee(me, "stock.view") && !canSee(me, "prod.pack") && !canSee(me, "trips.load")) redirect("/dashboard");
  return (
    <>
      <div className="top"><h1>تتبّع العلبة</h1><span className="pill">امسح ← اعرف مكانها وما حدث لها</span></div>
      <BoxLookup canFix={can(me, "stock.edit")} initial={sn ? Number(sn) || undefined : undefined} />
    </>
  );
}
