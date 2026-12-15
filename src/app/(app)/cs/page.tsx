import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import Inbox from "./Inbox";
import { saveCsSettings } from "./actions";

export default async function Cs({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "cs.agent") && !canSee(me, "cs.manage")) redirect("/dashboard");
  const sb = await supabaseServer();
  const [{ data: S }, { data: allStaff }, { data: G }] = await Promise.all([
    sb.from("settings").select("key,value").in("key", ["cs.canned", "cs.sla_minutes", "app.support", "cs.bot_open", "cs.bot_close"]),
    sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).order("name"),
    sb.from("grants").select("user_id,perm").in("perm", ["cs.agent", "cs.manage", "hr.view", "hr.messages"]),
  ]);
  // التوزيع على خدمة العملاء والـ HR بس (بالصلاحية أو بالوظيفة)
  const ok = new Set((G ?? []).map((g) => g.user_id as string));
  const agents = (allStaff ?? []).filter((p) => ok.has(p.id) || /خدم[هة] عملاء|HR|موارد بشري/i.test(String(p.job ?? "")));
  const g = (k: string) => (S ?? []).find((s) => s.key === k)?.value;
  const canned = (g("cs.canned") ?? []) as string[];
  const sla = Number(g("cs.sla_minutes") ?? 15);
  const site = "https://byraslan.vercel.app";
  const greet = `أهلاً بك في باي رسلان 👋\nاطلب من هنا: ${site}/order\nتابع طلبك أو كلّم خدمة العملاء: ${site}/help\nأو اكتب طلبك هنا وهنسجّله لك.`;
  return (
    <>
      <div className="top"><h1>الرسايل والتذاكر</h1><a className="btn pri" href="/cs/new" style={{ display: "inline-grid", placeItems: "center" }}>+ طلب أو حجز جديد</a></div>
      <Inbox me={me!.id} canned={canned} sla={sla} agents={(agents ?? []) as { id: string; name: string }[]} manage={can(me, "cs.manage")} openId={sp.t ? Number(sp.t) : null} />
      {can(me, "cs.manage") && (
        <details className="card"><summary><b>⚙️ إعدادات خدمة العملاء ورسالة الواتساب</b></summary><form action={saveCsSettings}>
          <h2>إعدادات خدمة العملاء</h2>
          <label className="fld">تُعتبر التذكرة متأخرة إذا لم يُرد عليها خلال (دقيقة)<input name="sla" defaultValue={sla} dir="ltr" style={{ width: 90 }} /></label>
          <label className="fld" style={{ display: "grid" }}>الردود الجاهزة — كل سطر رد<textarea name="canned" rows={6} defaultValue={canned.join("\n")} /></label>
          <label className="fld" style={{ display: "grid" }}>الرسالة الأوتوماتيك لما تذكرة تتفتح<textarea name="bot_open" rows={3} defaultValue={String(g("cs.bot_open") ?? "")} /></label>
          <label className="fld" style={{ display: "grid" }}>الرسالة الأوتوماتيك لما تذكرة تتقفل<textarea name="bot_close" rows={3} defaultValue={String(g("cs.bot_close") ?? "")} /></label>
          <div className="muted" style={{ fontSize: 12.5 }}>تقدر تكتب جوه الرسالة: <b>{"{تحية}"}</b> = «صباح الخير» من ٤ فجراً حتى ١١:٥٩ ظهراً و«مساء الخير» بعد ذلك · <b>{"{رقم}"}</b> = رقم التذكرة · <b>{"{الاسم}"}</b> = الاسم الأول للعميل (وإذا لم يكن له اسم «يا {"{الاسم}"}» تُحذف تلقائياً).</div>
          <button className="btn pri">احفظ</button>
          <h2 style={{ marginTop: 16 }}>رسالة الترحيب في واتساب بيزنس (مجاني)</h2>
          <div className="muted">في تطبيق واتساب بيزنس: الإعدادات ← أدوات الأعمال ← رسالة الترحيب، والصق هذه الرسالة:</div>
          <textarea readOnly rows={5} defaultValue={greet} style={{ width: "100%" }} />
          <div className="muted">ورابط خدمة العملاء للتطبيق والويب: <b dir="ltr">{site}/help</b> — لا توجد أي رسالة مدفوعة.</div>
        </form></details>
      )}
    </>
  );
}
