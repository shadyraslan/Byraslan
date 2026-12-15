import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import VehicleForm from "./VehicleForm";

type V = { id: number; name: string; plate: string | null; oil_every: number; km: number | null; km_at: string | null; oil_km: number | null; oil_at: string | null; to_oil: number | null;
  fuel_month_l: number | null; fuel_month_amount: number | null; fuel_month_km: number | null; last_service: { at: string; note: string; km: number; amount: number | null } | null };
type Lg = { id: number; kind: string; km: number; liters: number | null; amount: number | null; note: string | null; at: string; by: string | null; trip: number | null };
type Tm = { trip: number; truck: string; driver: string | null; loc: string; kind: string; temp: number; at: string; bad: boolean };
const K: Record<string, string> = { fuel: "⛽ سولار", oil: "🛢️ زيت", service: "🔧 صيانة", km: "🔢 عدّاد" };
const n = (x: number | null | undefined) => (x == null ? "—" : Number(x).toLocaleString("en-US"));
const d = (s: string | null) => (s ? new Date(s).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

/** العربيات: العدّاد والزيت والسولار والصيانة لكل عربية، وحرارة التلاجة عند كل فرع */
export default async function Fleet({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  const [{ data: fs }, { data: tl }] = await Promise.all([sb.rpc("fleet_status"), sb.rpc("trip_temps_list", { p_days: 14 })]);
  const V = (fs ?? []) as V[];
  const cur = V.find((x) => String(x.id) === sp.v) ?? V[0];
  const logs = cur ? (((await sb.rpc("vehicle_logs_list", { p_vehicle: cur.id, p_limit: 80 })).data ?? []) as Lg[]) : [];
  const T = (tl ?? []) as Tm[];
  const manage = can(me, "fleet.manage");
  return (
    <>
      <div className="top"><h1>العربيات</h1></div>
      <div className="muted" style={{ marginTop: -6, marginBottom: 10 }}>السواق يسجّل من تطبيق الموظفين («عربيتي»): السولار والزيت والصيانة بقراءة العدّاد، وحرارة التلاجة أول ما يوصل كل فرع وأول ما يتحرك.</div>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>العربية</th><th>آخر عدّاد</th><th>آخر زيت</th><th>متبقٍ على الزيت</th><th>سولار الشهر</th><th>آخر صيانة</th></tr></thead>
          <tbody>{V.map((v) => (
            <tr key={v.id} style={cur?.id === v.id ? { background: "color-mix(in srgb, var(--y) 12%, transparent)" } : undefined}>
              <td><a href={`?v=${v.id}`}><b>{v.name}</b></a>{v.plate && <div className="muted" style={{ fontSize: 12 }}>{v.plate}</div>}</td>
              <td className="num">{n(v.km)}<div className="muted" style={{ fontSize: 11.5 }}>{d(v.km_at)}</div></td>
              <td className="num">{v.oil_km != null ? `${n(v.oil_km)} كم` : "غير مسجّل"}<div className="muted" style={{ fontSize: 11.5 }}>كل {n(v.oil_every)} كم</div></td>
              <td className="num" style={{ color: v.to_oil != null && v.to_oil < 500 ? "var(--bad)" : undefined, fontWeight: 700 }}>{v.to_oil == null ? "—" : v.to_oil < 0 ? `فات ${n(-v.to_oil)} كم ⚠️` : `${n(v.to_oil)} كم`}</td>
              <td className="num">{v.fuel_month_l ? `${n(v.fuel_month_l)} لتر` : "—"}{v.fuel_month_amount ? <div className="muted" style={{ fontSize: 11.5 }}>{n(v.fuel_month_amount)} ج{v.fuel_month_km ? ` · ${n(v.fuel_month_km)} كم` : ""}</div> : null}</td>
              <td>{v.last_service ? <>{v.last_service.note}<div className="muted" style={{ fontSize: 11.5 }}>{d(v.last_service.at)}{v.last_service.amount ? ` · ${n(v.last_service.amount)} ج` : ""}</div></> : "—"}</td>
            </tr>))}
            {!V.length && <tr><td colSpan={6} className="muted">لا توجد عربيات — أضف أول عربية.</td></tr>}</tbody>
        </table>
      </div>
      {manage && <VehicleForm v={cur ? { id: cur.id, name: cur.name, plate: cur.plate, oil_every: cur.oil_every } : null} />}
      {cur && (
        <div className="card" style={{ overflowX: "auto" }}>
          <h2>سجل {cur.name}</h2>
          <table><thead><tr><th>الوقت</th><th>النوع</th><th>العدّاد</th><th>لترات</th><th>المبلغ</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
            <tbody>{logs.map((l) => <tr key={l.id}><td>{d(l.at)}</td><td>{K[l.kind] ?? l.kind}</td><td className="num">{n(l.km)}</td><td className="num">{l.liters ? n(l.liters) : ""}</td><td className="num">{l.amount ? n(l.amount) : ""}</td><td>{l.note}</td><td>{l.by}</td></tr>)}
              {!logs.length && <tr><td colSpan={7} className="muted">لا يوجد تسجيل بعد.</td></tr>}</tbody></table>
        </div>
      )}
      <div className="card" style={{ overflowX: "auto" }}>
        <h2>حرارة التلاجة (آخر ١٤ يوماً)</h2>
        <table><thead><tr><th>الوقت</th><th>الرحلة</th><th>السواق</th><th>الفرع</th><th></th><th>الحرارة</th></tr></thead>
          <tbody>{T.map((x, i) => <tr key={i}><td>{d(x.at)}</td><td>#{x.trip} · {x.truck}</td><td>{x.driver}</td><td>{x.loc}</td><td>{x.kind === "arrive" ? "وصول" : "تحرّك"}</td>
            <td className="num" style={{ color: x.bad ? "var(--bad)" : "var(--good)", fontWeight: 800 }}>{x.temp}°{x.bad ? " ⚠️" : ""}</td></tr>)}
            {!T.length && <tr><td colSpan={6} className="muted">لا يوجد تسجيل بعد.</td></tr>}</tbody></table>
      </div>
    </>
  );
}
