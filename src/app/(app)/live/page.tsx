import { redirect } from "next/navigation";
import { getMe } from "@/lib/perms";
import Live from "./Live";

/** لايف: المبيعات والإنتاج والفلوس والمخزون والناس دلوقتي — بتتحدّث كل ١٥ ثانية */
export default async function LivePage() {
  const me = await getMe();
  if (!me) redirect("/login");
  return <Live />;
}
