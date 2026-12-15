import { redirect } from "next/navigation";
import { getMe } from "@/lib/perms";
import Chat from "./Chat";

/** المحادثات الداخلية: فردي، وجروب لكل فرع والمصنع، والمديرين، وكل الشركة، والجروبات */
export default async function ChatPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/login");
  const sp = await searchParams;
  return <Chat me={me.id} start={sp.r ? Number(sp.r) : null} />;
}
