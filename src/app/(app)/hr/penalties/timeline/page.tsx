import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe } from "@/lib/perms";

type It = { id: number; no: number; label: string; kind: string; occurrence: number; action: string; days: number; amount: number | null; rest_days: number | null; rest_dates: string[] | null; reason: string; day: string; status: string; acked_at: string | null; cancel_note: string | null; by: string | null };
type Ty = { label: string; n: number; n6: number; last: string; days: number; amount: number; rest: number };
const A: Record<string, string> = { notice: "لفت نظر", warning: "إنذار كتابي", deduct: "خصم" };
const what = (i: It) => (i.kind === "money" ? `خصم ${i.amount} ج` : i.kind === "rest" ? `${i.rest_days} يوم من الإجازة الأسبوعية` : `${A[i.action]}${i.action === "deduct" ? ` ${i.days} يوم` : ""} — المرة ${i.occurrence}`);

/** سجل الموظف: تايم لاين بالمخالفات والجزاءات + عدد كل نوع (بدل التكرار الأوتوماتيك) */
export default async function Timeline({ searchParams }: { searchParams: Promise<{ u?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  if (!sp.u) redirect("/hr/penalties");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("penalty_timeline", { p_user: sp.u });
  if (error) return <div className="badmsg">{error.message}</div>;
  const d = data as { name: string; items: It[]; by_type: Ty[]; totals: { n: number; days: number; amount: number; rest: number } };
  return (
    <>
      <div className="top"><h1>سجل الجزاءات — {d.name}</h1><a className="btn" href="/hr/penalties">رجوع</a></div>
      <div className="card row" style={{ gap: 24 }}>
        <div><div className="muted">كل الجزاءات</div><b style={{ fontSize: 22 }}>{d.totals.n}</b></div>
        <div><div className="muted">أيام خصم</div><b style={{ fontSize: 22 }}>{d.totals.days}</b></div>
        <div><div className="muted">خصم مادي</div><b style={{ fontSize: 22 }}>{d.totals.amount} ج</b></div>
        <div><div className="muted">أيام راحة اتخصمت</div><b style={{ fontSize: 22 }}>{d.totals.rest}</b></div>
      </div>
      <div className="card">
        <h2>تراكمي لكل نوع غلطة</h2>
        <table><thead><tr><th>النوع</th><th>كل المرات</th><th>آخر 6 شهور</th><th>آخر مرة</th><th>الخصم</th></tr></thead>
          <tbody>{d.by_type.map((t) => (
            <tr key={t.label}><td><b>{t.label}</b></td><td className="num"><b>{t.n}</b></td><td className="num">{t.n6}</td><td className="num">{t.last}</td>
              <td>{[t.days ? `${t.days} يوم` : "", t.amount ? `${t.amount} ج` : "", t.rest ? `${t.rest} يوم راحة` : ""].filter(Boolean).join(" · ") || "—"}</td></tr>
          ))}{!d.by_type.length && <tr><td colSpan={5} className="muted">مفيش جزاءات</td></tr>}</tbody></table>
      </div>
      <div className="card">
        <h2>التايم لاين</h2>
        <div style={{ display: "grid", gap: 0 }}>
          {d.items.map((i) => (
            <div key={i.id} style={{ display: "grid", gridTemplateColumns: "92px 16px 1fr", gap: 10, opacity: i.status === "cancelled" ? 0.45 : 1 }}>
              <div className="num muted" style={{ paddingTop: 2 }}>{i.day}</div>
              <div style={{ position: "relative" }}><div style={{ position: "absolute", insetInlineStart: 7, top: 0, bottom: 0, width: 2, background: "var(--line)" }} /><div style={{ position: "relative", width: 16, height: 16, borderRadius: 99, marginTop: 3, background: i.status === "proposed" ? "#F5C800" : i.kind === "rule" && i.action !== "deduct" ? "#94a3b8" : "#dc2626" }} /></div>
              <div style={{ paddingBottom: 16 }}>
                <b>{i.label}</b> — {what(i)}{i.status === "proposed" ? " · مقترح" : i.status === "cancelled" ? ` · اتلغى${i.cancel_note ? `: ${i.cancel_note}` : ""}` : i.acked_at ? " · ✅ استلم" : " · ⏳ لسه ما أكدش"}
                <div style={{ fontSize: 13 }}>{i.reason}</div>
                {i.rest_dates?.length ? <div className="muted" style={{ fontSize: 12 }}>أيام الشغل بدل الراحة: {i.rest_dates.join("، ")}</div> : null}
                <div className="muted" style={{ fontSize: 12 }}>سجّله: {i.by ?? "—"} · رقم {i.no}</div>
              </div>
            </div>
          ))}
          {!d.items.length && <div className="muted">مفيش جزاءات</div>}
        </div>
      </div>
    </>
  );
}
