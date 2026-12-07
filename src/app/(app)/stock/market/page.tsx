import { redirect } from "next/navigation";
import { getMe, canSee } from "@/lib/perms";
import Board from "./Board";

/** كميات السوبر ماركت: كل الأصناف، رصيد كل فرع، رصيد الشريك (بيتعدّل يدوي)، اللي ظاهر في التطبيق، والقسم — وبتتحدّث لوحدها */
export default async function MarketStock() {
  const me = await getMe();
  if (!["market.stock", "stock.view", "stock.adjust", "partner.manage", "partner.upload"].some((p) => canSee(me, p))) redirect("/dashboard");
  return (
    <>
      <div className="top"><h1>كميات السوبر ماركت</h1></div>
      <Board />
    </>
  );
}
