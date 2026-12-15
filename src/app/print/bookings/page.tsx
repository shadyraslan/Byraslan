import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import PrintBtn from "../campaign/[id]/PrintBtn";
import XlsBtn from "./XlsBtn";

type L = { item_id: number; name: string; family_id: number | null; qty: number; price: number; unit?: string; note?: string | null };
type B = { id: number; no: number; day: string; slot: string; status: string; pay_method: string; location_id: string; branch: string; district: string | null;
  phone: string; customer: string | null; address: string | null; note: string | null; est_total: number; delivery_fee: number; total: number | null;
  deposit: number; deposit_paid: boolean; modified_count: number; lines: L[] | null };
type Sp = Record<string, string | undefined>;

const PAY: Record<string, string> = { cash: "كاش", card: "فيزا", instapay: "إنستاباي" };
const ST: Record<string, string> = { new: "مأكّد", accepted: "تم القبول", preparing: "قيد التجهيز", ready: "جاهز", out: "مع الطيار", delivered: "تم التسليم" };
const cairo = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const q2 = (n: number) => String(Math.round(n * 100) / 100);
const money = (n: number) => Math.round(n).toLocaleString("en");

/** تقرير الحجوزات للمصنع: «إجمالي» = المطلوب من كل صنف (بالقسم والميعاد) + التعليمات الخاصة والملاحظات، «تفصيلي» = كل حجز لوحده للتجهيز والمراجعة */
export default async function BookingsPrint({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "orders.handle") && !canSee(me, "orders.booking") && !canSee(me, "cs.agent")) redirect("/dashboard");
  const type = sp.type === "detail" ? "detail" : "sum";
  const from = sp.from ?? cairo(new Date(Date.now() + 86400000)), to = sp.to ?? from;
  const sb = await supabaseServer();
  let q = sb.from("v_bookings").select("*").gte("day", from).lte("day", to).neq("status", "cancelled").order("scheduled_for").limit(5000);
  if (sp.branch) q = q.eq("location_id", sp.branch);
  if (sp.slot) q = q.eq("slot", sp.slot);
  const [{ data }, { data: cx }, { data: locs }, { data: fams }] = await Promise.all([
    q,
    (() => { let c = sb.from("v_bookings").select("id", { count: "exact", head: true }).gte("day", from).lte("day", to).eq("status", "cancelled"); if (sp.branch) c = c.eq("location_id", sp.branch); if (sp.slot) c = c.eq("slot", sp.slot); return c; })().then((r) => ({ data: r.count ?? 0 })),
    sb.from("locations").select("id,name"),
    sb.from("families").select("id,name,parent_id,sort").order("sort"),
  ]);
  let R = ((data ?? []) as B[]).filter((b) => b.status !== "delivered" || sp.done === "1");
  const fam = sp.fam ? Number(sp.fam) : null;
  const famOf = new Map((fams ?? []).map((f) => [f.id as number, f as { id: number; name: string; parent_id: number | null; sort: number | null }]));
  const top = (id: number | null) => { let f = id ? famOf.get(id) : undefined; while (f?.parent_id && famOf.get(f.parent_id)) f = famOf.get(f.parent_id); return f; };
  const inFam = (l: L) => !fam || l.family_id === fam || top(l.family_id)?.id === fam;
  R = R.map((b) => ({ ...b, lines: (b.lines ?? []).filter(inFam) })).filter((b) => (b.lines ?? []).length > 0);
  const ids = [...new Set(R.flatMap((b) => (b.lines ?? []).map((l) => l.item_id)))];
  const { data: its } = ids.length ? await sb.from("items").select("id,code").in("id", ids) : { data: [] };
  const code = new Map((its ?? []).map((i) => [i.id as number, (i.code as string | null) ?? ""]));

  // الأعمدة: لو فرع واحد → عمود لكل ميعاد، لو كل الفروع → عمود لكل فرع
  const byBranch = !sp.branch;
  const cols = [...new Set(R.map((b) => (byBranch ? b.branch : b.slot || "—")))].sort();
  const colOf = (b: B) => (byBranch ? b.branch : b.slot || "—");

  type Row = { id: number; name: string; unit: string; code: string; sec: string; secSort: number; total: number; n: number; noted: number; by: Record<string, number> };
  const rows = new Map<number, Row>();
  const special: { b: B; l: L }[] = [];
  for (const b of R) for (const l of b.lines ?? []) {
    const t = top(l.family_id);
    const r = rows.get(l.item_id) ?? { id: l.item_id, name: l.name, unit: l.unit ?? "", code: code.get(l.item_id) ?? "", sec: t?.name ?? "بدون قسم", secSort: t?.sort ?? 999, total: 0, n: 0, noted: 0, by: {} };
    r.total += Number(l.qty); r.n++; r.by[colOf(b)] = (r.by[colOf(b)] ?? 0) + Number(l.qty);
    if (l.note?.trim()) { r.noted += Number(l.qty); special.push({ b, l }); }
    rows.set(l.item_id, r);
  }
  const secs = new Map<string, Row[]>();
  for (const r of [...rows.values()].sort((a, b) => a.secSort - b.secSort || a.sec.localeCompare(b.sec, "ar") || a.name.localeCompare(b.name, "ar"))) secs.set(r.sec, [...(secs.get(r.sec) ?? []), r]);
  const unitTotals = new Map<string, number>();
  for (const r of rows.values()) unitTotals.set(r.unit || "—", (unitTotals.get(r.unit || "—") ?? 0) + r.total);
  const notes = R.filter((b) => b.note?.trim());
  const modified = R.filter((b) => b.modified_count > 0);
  const toCollect = (b: B) => Number(b.total ?? Number(b.est_total) + Number(b.delivery_fee)) - (b.deposit_paid ? Number(b.deposit) : 0);

  const branchName = sp.branch ? (locs ?? []).find((l) => l.id === sp.branch)?.name ?? sp.branch : "كل الفروع";
  const famName = fam ? famOf.get(fam)?.name : null;
  const d = (s: string) => s.split("-").reverse().join("/");
  const period = from === to ? d(from) : `${d(from)} → ${d(to)}`;
  const printed = new Date().toLocaleString("en-GB", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const link = (t: string) => `?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(sp).filter(([, v]) => v != null)) as Record<string, string>), type: t })}`;
  const xls = {
    "المطلوب": [...secs.values()].flat().map((r) => ({ "القسم": r.sec, "الكود": r.code, "الصنف": r.name, "الوحدة": r.unit, ...Object.fromEntries(cols.map((c) => [c, r.by[c] ?? 0])), "الإجمالي": Math.round(r.total * 100) / 100, "منها بتعليمات": r.noted, "عدد الحجوزات": r.n })),
    "تعليمات خاصة": special.map(({ b, l }) => ({ "الحجز": b.no, "الميعاد": b.slot, "الفرع": b.branch, "العميل": b.customer ?? "", "الصنف": l.name, "الكمية": l.qty, "الوحدة": l.unit ?? "", "التعليمات": l.note ?? "" })),
    "الحجوزات": R.flatMap((b) => (b.lines ?? []).map((l) => ({ "الحجز": b.no, "اليوم": b.day, "الميعاد": b.slot, "الفرع": b.branch, "العميل": b.customer ?? "", "الموبايل": b.phone, "المنطقة": b.district ?? "",
      "العنوان": b.address ?? "", "الصنف": l.name, "الكود": code.get(l.item_id) ?? "", "الكمية": l.qty, "الوحدة": l.unit ?? "", "تعليمات الصنف": l.note ?? "", "ملاحظة الحجز": b.note ?? "",
      "الدفع": PAY[b.pay_method] ?? b.pay_method, "المطلوب تحصيله": Math.round(toCollect(b)), "اتعدّل": b.modified_count ? "أيوه" : "" }))),
  };

  return (
    <div dir="rtl" className="bk">
      <style>{`
        @page { size: A4; margin: 10mm 9mm }
        body { margin: 0; background: #fff; color: #000 }
        .bk { font-family: Cairo, Tahoma, sans-serif; font-size: 11px; max-width: 192mm; margin: 0 auto; padding: 10px 0 }
        .hd { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px; gap: 10px }
        .hd h1 { margin: 0; font-size: 18px } .hd .sub { font-size: 12px; margin-top: 2px } .hd .meta { font-size: 10px; text-align: left; white-space: nowrap }
        .sum { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 8px }
        .sum div { border: 1px solid #000; border-radius: 6px; padding: 3px 9px } .sum span { font-size: 10px; margin-inline-end: 6px } .sum b { font-size: 13px }
        .warn { border: 1.5px solid #000; background: #fff3bf; border-radius: 6px; padding: 4px 8px; margin: 6px 0; font-size: 10.5px }
        h2 { font-size: 13px; margin: 10px 0 3px; padding: 2px 8px; background: #F2B705; border-radius: 4px; break-after: avoid }
        table { width: 100%; border-collapse: collapse } thead { display: table-header-group } tr { break-inside: avoid }
        th { background: #000; color: #fff; padding: 3px; font-size: 10px; text-align: right; white-space: nowrap }
        td { border-bottom: 1px solid #bbb; padding: 3px; vertical-align: top }
        .n { direction: ltr; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap }
        .tot { font-weight: 800; font-size: 12px; background: #f4f4f1 } .ck { width: 9mm; text-align: center } .ck i { display: inline-block; width: 4mm; height: 4mm; border: 1.2px solid #000 }
        .note { font-weight: 700 } .muted { color: #555; font-size: 10px }
        .card { border: 1.5px solid #000; border-radius: 6px; padding: 5px 7px; margin-bottom: 6px; break-inside: avoid }
        .card .top { display: flex; justify-content: space-between; gap: 8px; border-bottom: 1px dashed #999; padding-bottom: 3px; margin-bottom: 3px }
        .card .no { font-size: 15px; font-weight: 900 } .card table td { border-bottom: 1px solid #ddd }
        .flag { display: inline-block; border: 1px solid #000; border-radius: 10px; padding: 0 6px; font-size: 9.5px; margin-inline-start: 4px }
        .sign { display: flex; gap: 18px; margin-top: 4px; font-size: 10px } .sign span { flex: 1; border-top: 1px solid #000; padding-top: 2px }
        .noprint { display: flex; gap: 8px; justify-content: center; margin-bottom: 10px; flex-wrap: wrap }
        .noprint a, .noprint button { font: inherit; font-weight: 700; padding: 6px 12px; border: 1px solid #000; border-radius: 8px; background: #fff; color: #000; text-decoration: none; cursor: pointer }
        .noprint a.on { background: #F2B705 }
        @media print { .noprint { display: none } .bk { padding: 0 } }
      `}</style>
      <div className="noprint">
        <a className={type === "sum" ? "on" : ""} href={link("sum")}>إجمالي</a>
        <a className={type === "detail" ? "on" : ""} href={link("detail")}>تفصيلي</a>
        <PrintBtn /><XlsBtn sheets={xls} name={`حجوزات ${from}${from === to ? "" : ` - ${to}`} ${branchName}`} />
        <a href="/bookings">→ الحجوزات</a>
      </div>
      <div className="hd">
        <div><h1>{type === "sum" ? "تجهيز الحجوزات — إجمالي" : "تجهيز الحجوزات — تفصيلي"}</h1>
          <div className="sub">يوم التسليم: <b>{period}</b> · {branchName}{sp.slot ? ` · ميعاد ${sp.slot}` : ""}{famName ? ` · ${famName}` : ""}</div></div>
        <div className="meta">تمت طباعة {printed}<br />{me?.name ?? ""}</div>
      </div>
      <div className="sum">
        <div><span>حجوزات</span><b className="n">{R.length}</b></div>
        {[...unitTotals.entries()].map(([u, t]) => <div key={u}><span>إجمالي {u}</span><b className="n">{q2(t)}</b></div>)}
        <div><span>أصناف</span><b className="n">{rows.size}</b></div>
        {special.length > 0 && <div><span>سطور بتعليمات</span><b className="n">{special.length}</b></div>}
        {Number(cx) > 0 && <div><span>ملغي (غير محسوب)</span><b className="n">{cx}</b></div>}
      </div>
      {modified.length > 0 && <div className="warn">⚠ {modified.length} حجز تم تعديله بعد إنشائه: {modified.map((b) => `#${b.no}`).join("، ")} — راجعهم قبل التجهيز.</div>}
      {!R.length && <div className="warn">لا توجد حجوزات في هذا اليوم بهذه الفلاتر.</div>}

      {type === "sum" ? (
        <>
          {[...secs.entries()].map(([sec, list]) => (
            <section key={sec}>
              <h2>{sec}</h2>
              <table>
                <thead><tr><th style={{ width: "13%" }}>الكود</th><th>الصنف</th>{cols.length > 1 && cols.map((c) => <th key={c} className="n">{c}</th>)}<th className="n">الإجمالي</th><th className="n">حجوزات</th><th className="ck">✓</th></tr></thead>
                <tbody>{list.map((r) => (
                  <tr key={r.id}>
                    <td className="n" style={{ textAlign: "right" }}>{r.code}</td>
                    <td><b>{r.name}</b>{r.noted > 0 && <span className="flag">منها {q2(r.noted)} بتعليمات ↓</span>}</td>
                    {cols.length > 1 && cols.map((c) => <td key={c} className="n">{r.by[c] ? q2(r.by[c]) : "—"}</td>)}
                    <td className="n tot">{q2(r.total)} <span className="muted">{r.unit}</span></td>
                    <td className="n">{r.n}</td><td className="ck"><i /></td>
                  </tr>))}</tbody>
              </table>
            </section>
          ))}
          {special.length > 0 && (
            <section>
              <h2>✂ أصناف بتعليمات خاصة (تُجهَّز منفصلة)</h2>
              <table><thead><tr><th className="n">الحجز</th><th>الميعاد</th><th>العميل</th><th>الصنف</th><th className="n">الكمية</th><th>التعليمات</th><th className="ck">✓</th></tr></thead>
                <tbody>{special.map(({ b, l }, i) => <tr key={i}><td className="n"><b>#{b.no}</b></td><td>{b.slot}{byBranch ? <div className="muted">{b.branch}</div> : null}</td><td>{b.customer ?? ""}</td><td><b>{l.name}</b></td><td className="n">{q2(l.qty)} {l.unit}</td><td className="note">{l.note}</td><td className="ck"><i /></td></tr>)}</tbody></table>
            </section>
          )}
          {notes.length > 0 && (
            <section>
              <h2>📝 ملاحظات الحجوزات</h2>
              <table><thead><tr><th className="n">الحجز</th><th>الميعاد</th><th>العميل</th><th>الملاحظة</th></tr></thead>
                <tbody>{notes.map((b) => <tr key={b.id}><td className="n"><b>#{b.no}</b></td><td>{b.slot}{byBranch ? <div className="muted">{b.branch}</div> : null}</td><td>{b.customer ?? ""}</td><td className="note">{b.note}</td></tr>)}</tbody></table>
            </section>
          )}
        </>
      ) : (
        R.map((b) => (
          <div key={b.id} className="card">
            <div className="top">
              <div><span className="no n">#{b.no}</span> <b>{b.customer ?? ""}</b> <span className="n">{b.phone}</span>
                {b.modified_count > 0 && <span className="flag">تم تعديل {b.modified_count}</span>}{ST[b.status] && b.status !== "new" && <span className="flag">{ST[b.status]}</span>}
                <div className="muted">{[b.district, b.address].filter(Boolean).join(" — ")}</div></div>
              <div style={{ textAlign: "left", whiteSpace: "nowrap" }}><b>{b.slot}</b>{from !== to && <div className="muted">{d(b.day)}</div>}{byBranch && <div className="muted">{b.branch}</div>}
                <div className="muted">{PAY[b.pay_method] ?? b.pay_method} · يتحصّل <b className="n">{money(toCollect(b))}</b></div></div>
            </div>
            <table><tbody>{(b.lines ?? []).map((l, i) => (
              <tr key={i}><td className="n" style={{ width: "13%", textAlign: "right" }}>{code.get(l.item_id) ?? ""}</td><td><b>{l.name}</b>{l.note && <div className="note">✂ {l.note}</div>}</td>
                <td className="n" style={{ width: "18%" }}><b>{q2(l.qty)}</b> {l.unit}</td><td className="muted" style={{ width: "16%" }}>الوزن الفعلي: ……</td><td className="ck"><i /></td></tr>))}</tbody></table>
            {b.note && <div className="note" style={{ marginTop: 3 }}>📝 {b.note}</div>}
            <div className="sign"><span>جهّزه</span><span>راجعه</span></div>
          </div>
        ))
      )}
    </div>
  );
}
