import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, need, canSee } from "@/lib/perms";

async function saveDistrict(fd: FormData) {
  "use server";
  await need("settings.edit");
  const sb = await supabaseServer();
  const id = Number(fd.get("id") || 0);
  const row = {
    name: String(fd.get("name") || "").trim(),
    city: String(fd.get("city") || "").trim(),
    branch: String(fd.get("branch") || "") || null,
    backup: String(fd.get("backup") || "") || null,
    fee: Number(fd.get("fee") || 0),
    active: fd.get("active") === "on",
  };
  if (!row.name || !row.city) return;
  // منطقة شغالة لازم يكون ليها فرع (قرار شادي ٢٣ ديسمبر)
  if (!row.branch && (row.active || !id)) redirect(`/zones?err=${encodeURIComponent(`اختار الفرع اللي هيوصّل «${row.name}» — مينفعش منطقة شغالة من غير فرع`)}`);
  const { error } = id ? await sb.from("districts").update(row).eq("id", id) : await sb.from("districts").insert({ ...row, active: true, sort: 999 });
  if (error) redirect(`/zones?err=${encodeURIComponent(error.message.includes("districts_active_needs_branch") ? "مينفعش منطقة شغالة من غير فرع" : error.message)}`);
  revalidatePath("/zones");
}

/** مكان الفرع: لينك جوجل ماب (حتى المختصر) أو «خط العرض، خط الطول» */
async function parseLoc(raw: string): Promise<{ lat: number; lng: number } | null> {
  const pick = (t: string) => {
    const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /[?&](?:q|ll|query|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /^\s*(-?\d+\.\d+)\s*[,،\s]\s*(-?\d+\.\d+)\s*$/];
    for (const r of pats) { const m = decodeURIComponent(t).match(r); if (m) return { lat: Number(m[1]), lng: Number(m[2]) }; }
    return null;
  };
  let t = raw.trim(); let hit = pick(t);
  // اللينك المختصر (maps.app.goo.gl): بنفتحه ونشوف بيودّي فين
  for (let i = 0; !hit && /^https?:\/\//.test(t) && i < 4; i++) {
    try {
      const r = await fetch(t, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0" } });
      const nx = r.headers.get("location");
      if (nx) { t = new URL(nx, t).toString(); hit = pick(t); continue; }
      hit = pick(await r.text()); break;
    } catch { break; }
  }
  return hit && Math.abs(hit.lat) <= 90 && Math.abs(hit.lng) <= 180 ? hit : null;
}

async function saveBranchLoc(fd: FormData) {
  "use server";
  await need("settings.edit");
  const sb = await supabaseServer();
  const raw = String(fd.get("loc") || "");
  const p = raw.trim() ? await parseLoc(raw) : null;
  if (raw.trim() && !p) redirect(`/zones?err=${encodeURIComponent("تعذّرت قراءة المكان من هذا الرابط — افتح الفرع على جوجل ماب، اضغط مطوّلاً على مكانه، وانسخ الرقمين اللذين يظهران (مثل 31.23, 29.95)")}`);
  await sb.from("locations").update({ lat: p?.lat ?? null, lng: p?.lng ?? null }).eq("id", String(fd.get("id")));
  revalidatePath("/zones");
  redirect("/zones?ok=1");
}

async function saveDelivery(fd: FormData) {
  "use server";
  await need("settings.edit");
  const sb = await supabaseServer();
  const n = (k: string, d: number) => { const v = Number(fd.get(k)); return Number.isFinite(v) && v >= 0 ? v : d; };
  await sb.from("settings").upsert({ key: "delivery.distance", updated_at: new Date().toISOString(), value: {
    on: fd.get("on") === "on", base_km: n("base_km", 3), base_fee: n("base_fee", 15), per_km: n("per_km", 5), max_km: n("max_km", 10),
    road_factor: Math.max(n("road_factor", 1.3), 1), round: n("round", 5), default_branch: String(fd.get("default_branch") || "") || null } });
  revalidatePath("/zones");
}

export default async function Zones({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "settings.edit") && !canSee(me, "orders.handle")) redirect("/dashboard");
  const edit = can(me, "settings.edit");
  const sb = await supabaseServer();
  const [{ data: ds }, { data: locs }, { data: miss }, { data: addrs }] = await Promise.all([
    sb.from("districts").select("*").order("city", { ascending: false }).order("sort").order("name"),
    sb.from("locations").select("id,name,lat,lng,type").in("type", ["dark", "shop"]).order("sort"),
    sb.from("zone_misses").select("district_id,text,at").order("id", { ascending: false }).limit(200),
    sb.from("customer_addresses").select("district_id").eq("active", true),
  ]);
  const { data: cfgRow } = await sb.from("settings").select("value").eq("key", "delivery.distance").maybeSingle();
  const dc = (cfgRow?.value ?? {}) as { on?: boolean; base_km?: number; base_fee?: number; per_km?: number; max_km?: number; road_factor?: number; round?: number; default_branch?: string | null };
  const feeAt = (km: number) => { let f = Number(dc.base_fee ?? 0) + Math.max(km - Number(dc.base_km ?? 0), 0) * Number(dc.per_km ?? 0); const r = Number(dc.round ?? 0); if (r > 0) f = Math.ceil(f / r) * r; return Math.round(f * 100) / 100; };
  const D = (ds ?? []).filter((d) => !d.auto_branch);
  const L = locs ?? [];
  const LN = new Map(L.map((l) => [l.id as string, l.name as string]));
  const cust = (id: number) => (addrs ?? []).filter((a) => Number(a.district_id) === id).length;
  const missBy = (id: number) => (miss ?? []).filter((m) => Number(m.district_id) === id).length;
  const sel = (name: string, v: string | null) => (
    <select name={name} defaultValue={v ?? ""} disabled={!edit} style={{ height: 34 }}>
      <option value="">— غير مغطّاة —</option>{L.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
    </select>
  );
  return (
    <>
      <div className="top"><h1>التوصيل</h1></div>
      {sp.ok && <div className="okmsg">تم الحفظ</div>}
      {sp.err && <div className="badmsg">{sp.err}</div>}
      <form action={saveDelivery} className="card">
        <h2>سعر التوصيل بالمسافة</h2>
        <div className="muted" style={{ fontSize: 13.5 }}>التطبيق يعرف مكان العميل، ويختار أقرب فرع تلقائياً، وسعر التوصيل يُحسب من المسافة. لا توضع أحياء يدوياً. إذا لم يحدد العميل مكانه يرى الأسعار العامة (الفرع الافتراضي)، ويُطلب منه المكان عند الطلب.</div>
        <label className="row" style={{ gap: 8, margin: "8px 0" }}><input type="checkbox" name="on" defaultChecked={dc.on !== false} disabled={!edit} style={{ width: 20, height: 20 }} /> السعر بالمسافة شغال</label>
        <div className="row">
          <label className="fld">أول كم كيلو<input name="base_km" type="number" min={0} step="0.5" defaultValue={dc.base_km ?? 3} disabled={!edit} /></label>
          <label className="fld">سعرهم (ج)<input name="base_fee" type="number" min={0} step="1" defaultValue={dc.base_fee ?? 15} disabled={!edit} /></label>
          <label className="fld">كل كم بعدهم (ج)<input name="per_km" type="number" min={0} step="0.5" defaultValue={dc.per_km ?? 5} disabled={!edit} /></label>
          <label className="fld">أبعد مسافة بنوصّلها (كم)<input name="max_km" type="number" min={0} step="0.5" defaultValue={dc.max_km ?? 10} disabled={!edit} /></label>
          <label className="fld">قرّب السعر لأقرب (ج)<input name="round" type="number" min={0} step="1" defaultValue={dc.round ?? 5} disabled={!edit} /></label>
          <label className="fld">معامل الطريق (المسافة على الخريطة × كم)<input name="road_factor" type="number" min={1} step="0.05" defaultValue={dc.road_factor ?? 1.3} disabled={!edit} /></label>
          <label className="fld">الفرع الافتراضي (الأسعار العامة)<select name="default_branch" defaultValue={dc.default_branch ?? ""} disabled={!edit}><option value="">أول فرع</option>{L.filter((l) => l.type === "dark").map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        </div>
        <div className="muted num" style={{ fontSize: 13, marginTop: 6 }}>مثال بهذه الأرقام: {[1, 3, 5, 7, 10].map((k) => `${k} كم = ${feeAt(k)} ج`).join(" · ")}</div>
        {edit && <button className="btn pri" style={{ marginTop: 8 }}>حفظ</button>}
      </form>
      <div className="card" style={{ overflowX: "auto" }}>
        <h2>مكان كل فرع</h2>
        <div className="muted" style={{ fontSize: 13 }}>الصق رابط الفرع من جوجل ماب (أي رابط، حتى المختصر)، أو رقمي المكان. الفرع الذي ليس له مكان لا يُختار تلقائياً.</div>
        <table><tbody>{L.filter((l) => l.type === "dark").map((l) => (
          <tr key={l.id}><td style={{ padding: 0 }}>
            <form action={saveBranchLoc} className="row" style={{ gap: 8, padding: "6px 8px", alignItems: "center" }}>
              <input type="hidden" name="id" value={l.id} />
              <b style={{ width: 110 }}>{l.name}</b>
              {l.lat != null ? <a className="num" href={`https://www.google.com/maps?q=${l.lat},${l.lng}`} target="_blank" rel="noreferrer" style={{ width: 190 }}>📍 {Number(l.lat).toFixed(5)}, {Number(l.lng).toFixed(5)}</a> : <span style={{ width: 190, color: "var(--bad)", fontWeight: 700 }}>⚠ ليس له مكان</span>}
              {edit && <><input name="loc" placeholder="لينك جوجل ماب أو 31.23, 29.95" dir="ltr" style={{ flex: 1, minWidth: 220, height: 34 }} /><button className="btn" style={{ height: 34 }}>حفظ المكان</button></>}
            </form>
          </td></tr>))}</tbody></table>
      </div>
      <details className="card">
        <summary><b>الأحياء القديمة (بالإيد)</b> <span className="muted">— التطبيق الجديد لا يستخدمها عندما يكون السعر بالمسافة مفعّلاً</span></summary>
      <div className="muted" style={{ fontSize: 13.5 }}>
        العميل يختار حيّه في التطبيق أو صفحة الطلب، ويذهب الطلب للفرع الأساسي لهذا الحي. إذا كان الأساسي مغلقاً، يذهب للاحتياطي. سعر التوصيل يُحسب من الحي.
        الحي الذي ليس له فرع يظهر للعميل "غير مغطّاة بعد"، ويُسجَّل عنوانه بالأسفل للمساعدة في اختيار مكان الفرع القادم.
      </div>
      {[...new Set(L.map((l) => l.id as string))].length > 0 && (
        <div className="kpis">
          {L.map((l) => <div key={l.id} className="kpi"><span>{l.name}</span><b className="num">{D.filter((d) => d.branch === l.id && d.active).length}</b><small>حي أساسي</small></div>)}
        </div>
      )}
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الحي</th><th>المدينة</th><th>الفرع الأساسي</th><th>الاحتياطي</th><th>التوصيل ج</th><th>شغال</th><th>عملاء</th><th>طلبات برّه</th><th></th></tr></thead>
          <tbody>
            {D.map((d) => (
              <tr key={d.id} style={!d.branch ? { background: "color-mix(in srgb, var(--bad) 7%, transparent)" } : undefined}>
                <td colSpan={9} style={{ padding: 0 }}>
                  <form action={saveDistrict} className="row" style={{ gap: 6, padding: "6px 8px", flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={d.id} />
                    <input name="name" defaultValue={d.name} disabled={!edit} style={{ width: 130, height: 34 }} />
                    <input name="city" defaultValue={d.city} disabled={!edit} style={{ width: 100, height: 34 }} />
                    {sel("branch", d.branch)}
                    {sel("backup", d.backup)}
                    <input name="fee" defaultValue={d.fee} disabled={!edit} dir="ltr" style={{ width: 70, height: 34 }} />
                    <input type="checkbox" name="active" defaultChecked={d.active} disabled={!edit} style={{ width: 20, height: 20 }} />
                    <span className="num" style={{ width: 50 }}>{cust(Number(d.id))}</span>
                    <span className="num" style={{ width: 60, color: missBy(Number(d.id)) ? "var(--bad)" : undefined }}>{missBy(Number(d.id))}</span>
                    {edit && <button className="btn" style={{ height: 34 }}>حفظ</button>}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <form action={saveDistrict} className="card row">
          <h2 style={{ width: "100%" }}>حي جديد</h2>
          <input name="name" placeholder="اسم الحي" required />
          <input name="city" placeholder="المدينة" required defaultValue="إسكندرية" />
          {sel("branch", null)}{sel("backup", null)}
          <input name="fee" placeholder="سعر التوصيل" dir="ltr" style={{ width: 110 }} />
          <button className="btn pri">+ ضيف الحي</button>
        </form>
      )}
      <div className="card">
        <h2>آخر عناوين برّه المناطق</h2>
        {(miss ?? []).slice(0, 30).map((m, i) => <div key={i} style={{ fontSize: 13.5 }}>• {D.find((d) => Number(d.id) === Number(m.district_id))?.name ?? "—"} — {m.text} <span className="muted num">{new Date(m.at).toLocaleDateString("en-CA")}</span></div>)}
        {!miss?.length && <div className="muted">لا يوجد</div>}
      </div>
      </details>
      <div className="muted" style={{ fontSize: 12.5 }}>الفروع: {L.map((l) => LN.get(l.id as string)).join(" · ")}</div>
    </>
  );
}
