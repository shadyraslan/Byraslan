import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import NewPayment, { Photos } from "./NewPayment";
import { VIA } from "./via";
import { cancelPayment, postPayment, returnPayment } from "./actions";

type Pay = { id: number; no: number; day: string; amount: number; note: string; paid_via: string; photos: string[]; status: string; entry_id: number | null; acc_note: string | null; by: string; at: string };
const VN = new Map(VIA);
const CR: Record<string, string> = { pocket: "3200", bank: "1120", safe: "1109", wallet: "1112" };
const ST: Record<string, [string, string]> = { new: ["مستنية المحاسب", "#b45309"], posted: ["اترحّلت ✓", "#15803d"], returned: ["المحاسب عنده سؤال", "#dc2626"], cancelled: ["ملغية", "#94a3b8"] };
const f = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** مصروفاتي: المؤسس يكتب اللي دفعه بسهولة، والمحاسب يرحّله على الحساب الصح */
export default async function MyPayments({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; all?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const mine = can(me, "acc.founder"), acc = can(me, "acc.post") || can(me, "acc.close");
  if (!mine && !acc) redirect("/");
  const sb = await supabaseServer();
  const [{ data: rows }, { data: accts }, { data: locs }, { data: people }] = await Promise.all([
    sb.from("founder_payments").select("*").order("id", { ascending: false }).limit(sp.all ? 1000 : 150),
    acc ? sb.from("gl_accounts").select("code,name").eq("postable", true).order("code") : Promise.resolve({ data: [] }),
    acc ? sb.from("locations").select("id,name").eq("active", true).order("sort") : Promise.resolve({ data: [] }),
    sb.from("profiles").select("id,name"),
  ]);
  const R = (rows ?? []) as Pay[];
  const PN = new Map((people ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));
  const A = (accts ?? []) as { code: string; name: string }[];
  const todo = R.filter((r) => r.status === "new" || r.status === "returned");
  const my = R.filter((r) => r.by === me.id);
  return (
    <>
      <div className="top"><h1>مصروفاتي</h1></div>
      {sp.ok && <div className="okmsg" style={{ marginBottom: 8 }}>{sp.ok}</div>}
      {sp.err && <div className="badmsg" style={{ marginBottom: 8 }}>{sp.err}</div>}
      {mine && <NewPayment />}

      {acc && (
        <div className="card">
          <h2>مستنية الترحيل ({todo.length})</h2>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>اختار الحساب المدين (اتصرف على إيه)، والدائن متكتب حسب «دفع منين» وتقدر تغيّره (من جيبي = جاري الشركاء ٣٢٠٠). الترحيل بيعمل قيد يدوي مربوط بالمصروف.</div>
          {!todo.length && <div className="muted">مفيش حاجة مستنية ✓</div>}
          <div style={{ display: "grid", gap: 10 }}>
            {todo.map((r) => (
              <div key={r.id} style={{ border: "1.5px solid var(--line)", borderRadius: 12, padding: 10, display: "grid", gap: 8 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div><b style={{ fontSize: 18 }}>{f(r.amount)} ج</b> — {r.note}</div>
                  <div className="muted" style={{ fontSize: 12.5 }}>رقم {r.no} · {r.day} · {VN.get(r.paid_via)} · {PN.get(r.by) ?? ""} <Photos paths={r.photos} /></div>
                </div>
                {r.acc_note && <div style={{ fontSize: 13, color: "#dc2626" }}>سؤالك: {r.acc_note}</div>}
                <form action={postPayment} className="row" style={{ alignItems: "end" }}>
                  <input type="hidden" name="id" value={r.id} />
                  <label className="fld" style={{ flex: "1 1 200px" }}>مدين (اتصرف على إيه)<select name="debit" required defaultValue=""><option value="" disabled>اختار</option>{A.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></label>
                  <label className="fld" style={{ flex: "1 1 200px" }}>دائن (دفع منين)<select name="credit" required defaultValue={CR[r.paid_via] ?? ""}><option value="" disabled>اختار</option>{A.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.name}</option>)}</select></label>
                  <label className="fld">الفرع (مركز التكلفة)<select name="loc" defaultValue=""><option value="">—</option>{((locs ?? []) as { id: string; name: string }[]).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
                  <label className="fld" style={{ flex: "1 1 200px" }}>البيان<input name="memo" defaultValue={`مصروف مؤسس ${r.no} — ${r.note}`} /></label>
                  <button className="btn pri">رحّل</button>
                </form>
                {r.status === "new" && (
                  <form action={returnPayment} className="row" style={{ alignItems: "end" }}>
                    <input type="hidden" name="id" value={r.id} />
                    <label className="fld" style={{ flex: 1 }}>عندك سؤال قبل الترحيل؟<input name="note" placeholder="مثلاً: الفاتورة دي لأنهي فرع؟" /></label>
                    <button className="btn">رجّعها بسؤال</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(mine ? my : R).length > 0 && (
        <div className="card">
          <h2>{mine ? "مصروفاتي" : "كل المصروفات"}</h2>
          <div style={{ display: "grid", gap: 6 }}>
            {(mine ? my : R).map((r) => (
              <div key={r.id} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
                <div><b>{f(r.amount)} ج</b> — {r.note} <span className="muted" style={{ fontSize: 12 }}>· {r.day} · {VN.get(r.paid_via)}</span>
                  {r.status === "returned" && r.acc_note && <div style={{ fontSize: 12.5, color: "#dc2626" }}>المحاسب بيسأل: {r.acc_note}</div>}</div>
                <div className="row" style={{ gap: 4 }}>
                  <Photos paths={r.photos} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: ST[r.status]?.[1] }}>{ST[r.status]?.[0]}</span>
                  {r.entry_id && acc && <Link className="btn sm" href={`/accounts/gl?t=je&src=${r.entry_id}`}>القيد</Link>}
                  {r.by === me.id && (r.status === "new" || r.status === "returned") && <form action={cancelPayment}><input type="hidden" name="id" value={r.id} /><button className="btn sm">إلغاء</button></form>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
