import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee, can, need } from "@/lib/perms";

type R = { code: string; item: string; unit: string; store: string | null; location_id: string; supplier: string | null; expires: string; days_left: number; received: number; remaining: number; cost: number | null };
const n = (x: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(x);

async function wasteLot(fd: FormData) {
  "use server";
  await need("stock.waste");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("raw_lot_waste", { p_code: String(fd.get("code")), p_qty: Number(fd.get("qty")), p_reason: String(fd.get("reason") ?? "") });
  revalidatePath("/stock/expiry/raw");
  const q = String(fd.get("d") ?? "");
  redirect(`/stock/expiry/raw?${q ? `d=${q}&` : ""}${error ? `err=${encodeURIComponent((error.message ?? "").replace(/^.*?ERROR:\s*/, ""))}` : "ok=" + encodeURIComponent("تم التحويل لهالك")}`);
}

/** صلاحية الخامات: اللوطات اللي فاضل منها حاجة في مخازن المصنع وصلاحيتها خلصت أو قربت — وتتحوّل هالك */
export default async function RawExpiry({ searchParams }: { searchParams: Promise<{ d?: string; ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me || !(me.isOwner || ["stock.view", "stock.waste", "purchase.edit", "prod.orders"].some((p) => canSee(me, p)))) redirect("/dashboard");
  const sb = await supabaseServer();
  const d = sp.d ? Math.max(0, Math.min(365, Number(sp.d) || 0)) : null;
  const { data, error } = await sb.rpc("raw_lots_expiring", { p_days: d });
  const L = (data ?? []) as R[];
  const exp = L.filter((r) => r.days_left < 0), soon = L.filter((r) => r.days_left >= 0);
  const val = (x: R[]) => Math.round(x.reduce((a, r) => a + Number(r.remaining) * Number(r.cost ?? 0), 0));
  const canWaste = me.isOwner || can(me, "stock.waste");
  const row = (r: R) => (
    <tr key={r.code}>
      <td><b>{r.item}</b><div className="muted" style={{ fontSize: 12 }}>لوط {r.code}{r.supplier ? ` — ${r.supplier}` : ""}</div></td>
      <td>{r.store ?? r.location_id}</td>
      <td className="num" style={{ color: r.days_left < 0 ? "var(--bad)" : r.days_left <= 1 ? "#d97706" : undefined, fontWeight: 700 }}>
        {r.expires}<div style={{ fontSize: 12 }}>{r.days_left < 0 ? `انتهت منذ ${-r.days_left} يوم` : r.days_left === 0 ? "تنتهي اليوم" : `باقي ${r.days_left} يوم`}</div></td>
      <td className="num">{n(Number(r.remaining))} {r.unit}<div className="muted" style={{ fontSize: 12 }}>من {n(Number(r.received))}</div></td>
      <td>{canWaste && (
        <form action={wasteLot} className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
          <input type="hidden" name="code" value={r.code} />
          <input type="hidden" name="d" value={sp.d ?? ""} />
          <input name="qty" defaultValue={Number(r.remaining)} inputMode="decimal" dir="ltr" style={{ width: 80, height: 34 }} />
          <input name="reason" placeholder="السبب" style={{ width: 110, height: 34 }} />
          <button className="btn" style={{ height: 34 }}>🗑 هالك</button>
        </form>
      )}</td>
    </tr>
  );
  return (
    <>
      <div className="crumbs"><Link href="/stock/expiry">الصلاحية</Link> ‹ <span>الخامات</span></div>
      <div className="top"><h1>صلاحية الخامات</h1></div>
      {error && <div className="badmsg">{error.message}</div>}
      {sp.err && <div className="badmsg">{sp.err}</div>}
      {sp.ok && <div className="okmsg">{sp.ok}</div>}
      <div className="kpis">
        <div className={`kpi${exp.length ? " hl" : ""}`}><span>انتهت صلاحيتها</span><b className="num">{exp.length}</b><small>{val(exp)} ج بالتكلفة</small></div>
        <div className="kpi"><span>ستنتهي قريباً</span><b className="num">{soon.length}</b><small>{val(soon)} ج بالتكلفة</small></div>
      </div>
      <form className="card row" style={{ alignItems: "end", gap: 8 }}>
        <label className="fld">اعرض ما سينتهي خلال (يوم)<input name="d" defaultValue={sp.d ?? ""} placeholder="٣" inputMode="numeric" dir="ltr" style={{ width: 80 }} /></label>
        <button className="btn">اعرض</button>
        <span className="muted" style={{ fontSize: 12.5 }}>المتبقي من كل لوط محسوب على أن الأقدم يُصرف أولاً. ويوجد إشعار يومي صباحاً بما انتهى أو متبقٍ له ٣ أيام.</span>
      </form>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الخامة</th><th>المخزن</th><th>الصلاحية</th><th>المتبقي</th><th></th></tr></thead>
          <tbody>{[...exp, ...soon].map(row)}{!L.length && <tr><td colSpan={5} className="muted">لا توجد خامات انتهت صلاحيتها أو اقتربت 👌</td></tr>}</tbody>
        </table>
      </div>
    </>
  );
}
