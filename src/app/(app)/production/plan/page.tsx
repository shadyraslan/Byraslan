import Link from "next/link";
import { quickOrder } from "../actions";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";

type P = { item_id: number; name: string; unit: string; req: number; per: { loc: string; qty: number; trip_at: string; status: string }[]; fmin: number; stock: number; running: number; running_n: number; make: number; route: boolean; next: string | null };
const r3 = (n: number) => Math.round(Number(n) * 1000) / 1000;
const t = (s: string) => new Date(s).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "short", hour: "numeric", minute: "2-digit" });

/** خطة الإنتاج: طلبات الفروع + الحد الأدنى للمصنع − الجاهز في المصنع − اللي بيتعمل دلوقتي */
export default async function Plan({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!["prod.orders", "stock.view", "trips.load"].some((p) => canSee(me, p))) redirect("/dashboard");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("prod_plan");
  const P = (data ?? []) as P[];
  const todo = P.filter((p) => p.make > 0);
  const [{ data: prods }, { data: mins }] = await Promise.all([
    sb.from("items").select("id,name").eq("active", true).eq("kind", "product").neq("arm", "market").is("deleted_at", null).order("name"),
    sb.from("stock_min").select("item_id,min_qty").gt("min_qty", 0),
  ]);
  const hasMin = new Set((mins ?? []).map((m) => Number(m.item_id)));
  const noMin = (prods ?? []).filter((i) => !hasMin.has(Number(i.id)));
  return (
    <>
      <div className="top"><h1>خطة الإنتاج {todo.length ? `· ${todo.length} صنف محتاج يتعمل` : ""}</h1></div>
      <div className="muted" style={{ marginTop: -6, marginBottom: 10 }}>المطلوب إنتاجه = طلبات الفروع (من «طلبات الفروع التلقائية») + الحد الأدنى لمخزون المصنع − الجاهز في المصنع − أوامر الإنتاج الجارية. أمر الإنتاج يُنشئه يدوياً من لديه صلاحية «أوامر الإنتاج»، والناتج يُوزَّع على الفروع وقت تحميل العربية.</div>
      {error && <div className="badmsg">{error.message}</div>}
      {sp.ok && <div className="okmsg">{sp.ok}</div>}
      {sp.err && <div className="badmsg">{sp.err}</div>}
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>المنتج</th><th>طلبات الفروع</th><th>حد المصنع</th><th>جاهز في المصنع</th><th>قيد الإنتاج</th><th>المطلوب يتعمل</th><th></th></tr></thead>
          <tbody>{P.map((p) => (
            <tr key={p.item_id}>
              <td><Link href={`/items/${p.item_id}`}><b>{p.name}</b></Link>{p.next && <div className="muted" style={{ fontSize: 12 }}>أول عربية: {t(p.next)}</div>}</td>
              <td className="num">{r3(p.req)} {p.unit}{p.per.length > 0 && <div className="muted" style={{ fontSize: 12 }}>{p.per.map((x, i) => <div key={i}>{x.loc}: {r3(x.qty)}</div>)}</div>}</td>
              <td className="num">{r3(p.fmin)}</td>
              <td className="num">{r3(p.stock)}</td>
              <td className="num">{p.running_n ? `${r3(p.running)} (${p.running_n} أمر)` : "—"}</td>
              <td className="num" style={{ color: p.make > 0 ? "var(--bad)" : "var(--good)", fontWeight: 800 }}>{p.make > 0 ? `${r3(p.make)} ${p.unit}` : "متغطّي ✓"}</td>
              <td>{p.make > 0 && (!p.route ? <span className="muted">ليس له مسار على الغرف — <Link href="/production/routes">حدده</Link></span>
                : can(me, "prod.orders") ? <form action={quickOrder} className="row" style={{ gap: 4 }}><input type="hidden" name="item" value={p.item_id} /><input type="hidden" name="back" value="/production/plan" /><input name="qty" defaultValue={Math.ceil(p.make)} inputMode="decimal" dir="ltr" style={{ width: 70, height: 34 }} /><button className="btn pri" style={{ height: 34 }}>اعمل أمر إنتاج</button></form> : null)}</td>
            </tr>))}
            {!P.length && <tr><td colSpan={7} className="muted">لا توجد طلبات من الفروع ولا حد أدنى للمصنع — كل شيء مغطّى.</td></tr>}
          </tbody>
        </table>
      </div>
      {noMin.length > 0 && (
        <div className="card" style={{ borderColor: "var(--bad)" }}>
          <h2>منتجات ليس لها حد أدنى في أي مكان ({noMin.length})</h2>
          <div className="muted" style={{ marginBottom: 6 }}>هذه لن تُطلب تلقائياً ولن تدخل الخطة حتى تضع لها حداً أدنى في الفروع (أو في المصنع) من صفحة الصنف.</div>
          <div className="row" style={{ gap: 6 }}>{noMin.map((i) => <Link key={i.id} className="pill" href={`/items/${i.id}`}>{i.name}</Link>)}</div>
        </div>
      )}
    </>
  );
}
