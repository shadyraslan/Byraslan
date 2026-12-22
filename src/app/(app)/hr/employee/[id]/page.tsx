import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";

type P = {
  id: string; name: string; phone: string | null; job: string | null; loc: string | null; manager: string | null; hire_date: string | null; rest_day: number | null; shift_start: string | null;
  pay: { type: string; base: number; allowances: number; per_order: number } | null;
  rules: { hours: string; flex: number | null; place: string; template: string | null } | null;
  today: { kind: string; at: string; loc: string | null; status: string }[];
  month: { present: number; absent: number; late: number; late_min: number; early: number; early_min: number; worked_hours: number; ot_hours: number; req_days: number };
  days: { d: string; i: string | null; o: string | null }[];
  annual_left: number; custody: number; penalties: { n: number; month: number }; leaves_pending: number;
  sales_month: { n: number; v: number }; projects: { id: number; name: string; role: string }[];
};
const DAYS = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const PLACE: Record<string, string> = { branch: "من فرعه بس", places: "من فروع محددة", any: "من فرع أو مكان متسجّل ليه", free: "من أي مكان", pilot: "طيار: من فرعه" };
const PT: Record<string, string> = { monthly: "شهري", daily: "يومي", hourly: "بالساعة" };
const f = (n: number) => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })} ج`;

/** ملف الموظف */
export default async function Employee({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("staff_profile", { p_user: id });
  if (error) return <div className="badmsg">{error.message}</div>;
  const p = data as P;
  const { data: lb } = await sb.rpc("leave_book", { p_user: id, p_year: null });
  const book = lb as { year: number; entitled: number; company_days: number; annual_used: number; casual_used: number; casual_cap: number; left: number; casual_left: number; sick_days: number; unpaid_days: number;
    items: { id: number; label: string; from: string; to: string | null; days: number; status: string; by: string | null; note: string | null }[] } | null;
  const last = p.today[p.today.length - 1];
  const inNow = last?.kind === "in";
  const K = ({ t, v, bad }: { t: string; v: string; bad?: boolean }) => <div className="card" style={{ flex: "1 1 150px", margin: 0 }}><div className="muted" style={{ fontSize: 12.5 }}>{t}</div><b style={{ fontSize: 20, color: bad ? "var(--bad)" : undefined }}>{v}</b></div>;
  return (
    <>
      <div className="top"><h1>{p.name}</h1><span className="muted">{[p.job, p.loc].filter(Boolean).join(" · ")}</span></div>
      <div className="card" style={{ background: "#121212", color: "#fff", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ width: 12, height: 12, borderRadius: 6, background: inNow ? "#22c55e" : "#666" }} />
        <b style={{ fontSize: 18 }}>{inNow ? `حاضر من ${last?.at}${last?.loc ? ` في ${last.loc}` : ""}` : last ? `انصرف ${last.at}` : "ما حضرش النهارده"}</b>
        {p.phone && <a className="btn pri" href={`tel:${p.phone}`} style={{ marginInlineStart: "auto" }}>📞 {p.phone}</a>}
      </div>
      <div className="row" style={{ gap: 10, marginBottom: 12 }}>
        <K t="أيام حضور الشهر ده" v={`${p.month.present} من ${p.month.req_days}`} />
        <K t="ساعات شغل" v={String(p.month.worked_hours)} />
        <K t="غياب" v={String(p.month.absent)} bad={!!p.month.absent} />
        <K t="تأخير" v={p.month.late ? `${p.month.late} مرة (${p.month.late_min} د)` : "0"} bad={!!p.month.late} />
        <K t="رصيد السنوي" v={`${p.annual_left} يوم`} />
        <K t="جزاءات الشهر ده" v={String(p.penalties.month)} bad={!!p.penalties.month} />
        {Number(p.custody) !== 0 && <K t="عهدة معاه" v={f(p.custody)} />}
        {p.sales_month.n > 0 && <K t="مبيعاته كاشير الشهر ده" v={f(p.sales_month.v)} />}
      </div>
      {book && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h2>سجل الإجازات {book.year}</h2>
          <div className="row" style={{ gap: 10, marginBottom: 10 }}>
            <K t="فاضل سنوي" v={`${book.left} من ${book.entitled}${book.company_days ? ` (−${book.company_days} شركة)` : ""}`} />
            <K t="منها عارضة فاضل" v={`${book.casual_left} من ${book.casual_cap}`} />
            <K t="خد سنوي" v={String(book.annual_used)} />
            <K t="خد عارضة" v={String(book.casual_used)} />
            <K t="مرضي" v={String(book.sick_days)} />
            <K t="بدون مرتب" v={String(book.unpaid_days)} />
          </div>
          <table><thead><tr><th>النوع</th><th>من</th><th>لـ</th><th>أيام</th><th>الحالة</th><th>مين</th><th>ملاحظة</th></tr></thead><tbody>
            {book.items.map((x) => <tr key={x.id} style={{ opacity: x.status === "rejected" ? 0.5 : 1 }}><td>{x.label}</td><td className="num">{x.from}</td><td className="num">{x.to ?? x.from}</td><td className="num">{x.days}</td>
              <td>{x.status === "approved" ? "اتوافق" : x.status === "pending" ? "مستني" : "اترفض"}</td><td>{x.by ?? "—"}</td><td className="muted">{x.note ?? ""}</td></tr>)}
            {!book.items.length && <tr><td colSpan={7} className="muted">مفيش إجازات السنة دي</td></tr>}
          </tbody></table>
        </div>
      )}
      <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
        <div className="card" style={{ flex: "1 1 320px" }}>
          <h2>آخر أسبوعين</h2>
          <table><thead><tr><th>اليوم</th><th>حضور</th><th>انصراف</th></tr></thead><tbody>
            {p.days.map((x, i) => <tr key={x.d}><td>{DAYS[new Date(x.d + "T12:00:00").getDay()]} {x.d.slice(5).split("-").reverse().join("/")}</td><td className="num">{x.i ?? "—"}</td><td className="num">{x.o ?? (i === 0 && inNow ? "لسه" : <span style={{ color: "var(--bad)" }}>ما سجّلش</span>)}</td></tr>)}
            {!p.days.length && <tr><td colSpan={3} className="muted">مفيش حضور</td></tr>}
          </tbody></table>
        </div>
        <div className="card" style={{ flex: "1 1 320px" }}>
          <h2>بياناته</h2>
          <table><tbody>
            {[["المدير المباشر", p.manager], ["تاريخ التعيين", p.hire_date],
              ["الوردية", p.rules?.template ?? (p.rules?.hours === "flex" ? `مرنة ${p.rules.flex ?? ""} ساعة` : p.shift_start ? `من ${p.shift_start}` : null)],
              ["الراحة", p.rest_day == null ? null : p.rest_day === -1 ? "مرنة (المدير بيحددها)" : DAYS[p.rest_day]],
              ["الحضور", p.rules ? (PLACE[p.rules.place] ?? p.rules.place) : null],
              ["المرتب", p.pay ? `${f(p.pay.base)} ${PT[p.pay.type] ?? ""}${Number(p.pay.allowances) ? ` + بدلات ${f(p.pay.allowances)}` : ""}` : null],
              ["طلبات مستنية", p.leaves_pending ? String(p.leaves_pending) : null]].filter(([, v]) => v).map(([a, v]) => <tr key={a as string}><td className="muted">{a}</td><td><b>{v}</b></td></tr>)}
          </tbody></table>
          <div className="row" style={{ marginTop: 10 }}>
            <Link className="btn" href={`/hr/penalties/timeline?u=${p.id}`}>📜 سجل الجزاءات</Link>
            <Link className="btn" href={`/hr/attendance-rules`}>قواعد الحضور</Link>
          </div>
          {!!p.projects.length && <><h2 style={{ marginTop: 14 }}>مشاريعه</h2>{p.projects.map((x) => <div key={x.id}><Link href={`/projects/${x.id}`}>📁 {x.name}</Link></div>)}</>}
        </div>
      </div>
    </>
  );
}
