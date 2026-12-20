import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";
import Tabs, { Flash } from "../Tabs";
import { saveRestDays } from "./actions";

type St = { id: string; name: string; job: string | null; per_month: number; manager: string | null; days: string[]; worked: string[]; annual_left: number; can: boolean };
const MN = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const WD = ["حد", "اتنين", "تلات", "أربع", "خميس", "جمعة", "سبت"];
const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;

/** أيام الراحة المرنة: المدير المباشر (وبعده الموارد البشرية) يحدد أيام راحة كل موظف في الشهر */
export default async function RestDays({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; m?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const now = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" }) + "T00:00:00Z");
  const cur = ym(now);
  const next = ym(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
  const m = sp.m && /^\d{4}-\d{2}-01$/.test(sp.m) ? sp.m : cur;
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("flex_rest_list", { p_month: m });
  if (error) return <div className="badmsg">{error.message}</div>;
  const staff = (data as { staff: St[] }).staff;
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
  const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const days = Array.from({ length: n }, (_, i) => `${m.slice(0, 8)}${String(i + 1).padStart(2, "0")}`);
  const today = now.toISOString().slice(0, 10);
  return (
    <>
      <div className="top"><h1>أيام الراحة المرنة</h1></div>
      <Tabs cur="/hr/shifts" />
      <Flash sp={sp} />
      <div className="muted" style={{ fontSize: 13, marginTop: -6, marginBottom: 10 }}>للموظفين اللي راحتهم «مرنة» في بيانات الصرف. المدير المباشر يعلّم أيام الراحة ويقدر يعدّلها، والموارد البشرية كمان. أي يوم زيادة عن العدد المسموح بيتخصم من رصيد إجازته السنوية تلقائي، واليوم اللي مش متعلّم ومفيهوش حضور = غياب.</div>
      <div className="row" style={{ marginBottom: 10 }}>
        {[cur, next].map((x) => <a key={x} href={`/hr/rest-days?m=${x}`} className={`btn${x === m ? " pri" : ""}`}>{MN[Number(x.slice(5, 7)) - 1]} {x.slice(0, 4)}</a>)}
      </div>
      {!staff.length && <div className="card muted">مفيش موظفين راحتهم مرنة تحت إيدك. خلّي «الراحة» = «مرنة» من بيانات الصرف.</div>}
      {staff.map((s) => {
        const set = new Set(s.days), worked = new Set(s.worked);
        const extra = Math.max(0, s.days.length - s.per_month);
        return (
          <form key={s.id} action={saveRestDays} className="card" style={{ display: "grid", gap: 8 }}>
            <input type="hidden" name="user" value={s.id} /><input type="hidden" name="m" value={m} />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><b>{s.name}</b> <span className="muted" style={{ fontSize: 12 }}>{s.job}{s.manager ? ` · مديره: ${s.manager}` : ""}</span></div>
              <div style={{ fontSize: 13 }}>متعلّم <b>{s.days.length}</b> من {s.per_month}{extra ? <span style={{ color: "#b91c1c" }}> · {extra} زيادة من السنوي</span> : null} · السنوي الفاضل <b>{s.annual_left}</b></div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, maxWidth: 520 }}>
              {Array.from({ length: new Date(days[0] + "T00:00:00Z").getUTCDay() }, (_, i) => <div key={`e${i}`} />)}
              {days.map((d) => {
                const wd = new Date(d + "T00:00:00Z").getUTCDay();
                const w = worked.has(d);
                return (
                  <label key={d} title={w ? "حضر اليوم ده" : ""} style={{ border: "1.5px solid var(--line)", borderRadius: 8, padding: "4px 2px", textAlign: "center", fontSize: 12, cursor: s.can && !w ? "pointer" : "default", opacity: w ? 0.45 : 1, background: set.has(d) ? "#F5C800" : d === today ? "#f1f5f9" : undefined }}>
                    <div className="muted" style={{ fontSize: 10.5 }}>{WD[wd]}</div>
                    <b>{Number(d.slice(8))}</b>
                    <div><input type="checkbox" name="d" value={d} defaultChecked={set.has(d)} disabled={!s.can || w} /></div>
                  </label>
                );
              })}
            </div>
            {s.can && <button className="btn pri" style={{ justifySelf: "start" }}>احفظ أيام الراحة</button>}
          </form>
        );
      })}
    </>
  );
}
