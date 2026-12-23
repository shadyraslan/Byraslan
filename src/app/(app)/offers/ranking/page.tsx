import { fetchAll } from "@/lib/fetchAll";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, need, canSee } from "@/lib/perms";

type Sp = { t?: string; q?: string; only?: string; msg?: string };
const KIND: Record<string, string> = { pin: "تثبيت فوق", clear: "تصفية (أريد التخلص منه)", sponsor: "مكان عرض لشركة" };
const U: Record<string, string> = { g: "جم", ml: "مل", pc: "قطعة" };
const sizeTxt = (q: number | null, u: string | null) => (u === "w" ? "بالوزن" : q == null ? "" : u === "g" && q >= 1000 ? `${q / 1000} كيلو` : `${q} ${U[u ?? ""] ?? ""}`);

async function addBoost(fd: FormData) {
  "use server";
  await need("app.ranking");
  const sb = await supabaseServer();
  const [what, id] = String(fd.get("what") || "").split(":");
  const { error } = await sb.rpc("save_boost", { p: {
    item_id: what === "i" ? id : null, brand_id: what === "b" ? id : null, owner: what === "c" ? decodeURIComponent(id) : null, family_id: String(fd.get("family") || ""), kind: String(fd.get("kind") || "pin"),
    company: String(fd.get("company") || ""), amount: String(fd.get("amount") || ""), show_badge: fd.get("badge") === "on", rank: String(fd.get("rank") || "1"),
    starts_at: fd.get("from") ? `${fd.get("from")}T00:00:00+02:00` : "", ends_at: fd.get("to") ? `${fd.get("to")}T23:59:59+02:00` : "", note: String(fd.get("note") || "") } });
  revalidatePath("/offers/ranking");
  redirect(`/offers/ranking?msg=${encodeURIComponent(error ? `❌ ${error.message.replace(/^.*?ERROR:\s*/, "")}` : "تمت الإضافة")}`);
}
async function toggleBoost(fd: FormData) {
  "use server";
  await need("app.ranking");
  const sb = await supabaseServer();
  await sb.rpc("save_boost", { p: { id: String(fd.get("id")), active: fd.get("active") === "1" } });
  revalidatePath("/offers/ranking");
}
async function saveCompany(fd: FormData) {
  "use server";
  await need("app.ranking");
  const sb = await supabaseServer();
  await sb.rpc("save_brand_company", { p_brand: Number(fd.get("id")), p_company: String(fd.get("company") || "") });
  revalidatePath("/offers/ranking");
}
async function saveSort(fd: FormData) {
  "use server";
  await need("app.ranking");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_item_sort", { p_item: Number(fd.get("id")), p_brand: String(fd.get("brand") || ""), p_line: String(fd.get("line") || ""), p_size: String(fd.get("size") || ""), p_auto: fd.get("auto") === "1" });
  revalidatePath("/offers/ranking");
  if (error) redirect(`/offers/ranking?t=sort&msg=${encodeURIComponent(`❌ ${error.message}`)}`);
}

/** ترتيب المنتجات في التطبيق: الرفع لفوق (تثبيت / تصفية / إعلان شركة) + مراجعة الماركة والحجم اللي الترتيب ماشي عليهم */
export default async function Ranking({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!canSee(me, "app.ranking")) redirect("/dashboard");
  const sb = await supabaseServer();
  const [{ data: boosts }, { data: items }, { data: brands }, { data: fams }, { data: rank }] = await Promise.all([
    sb.from("item_boosts").select("*").order("active", { ascending: false }).order("id", { ascending: false }).limit(200),
    fetchAll((a, b) => sb.from("items").select("id,name,code,arm,brand_id,line_key,size_q,size_u,sort_manual,family_id").eq("active", true).is("deleted_at", null).order("name").order("id").range(a, b)),
    sb.from("brands").select("id,name,generic,company").order("name"),
    sb.from("families").select("id,name,parent_id").order("sort"),
    sb.from("item_sales_rank").select("item_id,net"),
  ]);
  const I = items ?? [], B = brands ?? [], F = fams ?? [];
  const BN = new Map(B.map((b) => [b.id as number, b.name as string]));
  const IN = new Map(I.map((i) => [i.id as number, i.name as string]));
  const FN = new Map(F.map((f) => [f.id as number, f.name as string]));
  const net = new Map((rank ?? []).map((r) => [r.item_id as number, Number(r.net)]));
  const brandNet = new Map<number, number>();
  for (const i of I) if (i.brand_id) brandNet.set(i.brand_id as number, (brandNet.get(i.brand_id as number) ?? 0) + (net.get(i.id as number) ?? 0));
  const now = Date.now();
  const live = (b: { active: boolean; starts_at: string; ends_at: string | null }) => b.active && new Date(b.starts_at).getTime() <= now && (!b.ends_at || new Date(b.ends_at).getTime() > now);
  const t = sp.t === "sort" ? "sort" : "boost";
  const tab = (k: string, l: string) => <a href={`/offers/ranking?t=${k}`} className={t === k ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>{l}</a>;
  const market = I.filter((i) => i.arm === "market");
  const q = (sp.q ?? "").trim();
  const rows = market.filter((i) => (!q || String(i.name).includes(q) || String(i.code ?? "") === q) && (sp.only !== "missing" || !i.brand_id || BN.get(i.brand_id as number) === "بدون ماركة" || !i.size_u));
  return (
    <>
      <div className="top"><h1>ترتيب المنتجات في التطبيق</h1></div>
      {sp.msg && <div className={sp.msg.startsWith("❌") ? "badmsg" : "okmsg"} style={{ marginBottom: 8 }}>{sp.msg}</div>}
      <div className="card muted" style={{ fontSize: 13.5 }}>
        الترتيب أوتوماتيك جوه كل قسم فرعي: <b>المرفوع لفوق</b> الأول ← <b>المتاح</b> قبل المنتهي ← <b>المعبّأ</b> قبل الذي بالوزن ← <b>الماركات الأكثر مبيعًا</b> (آخر ٩٠ يوماً، يُحدَّث كل ساعة) ← <b>نفس المنتج جنب بعض</b> ← <b>الحجم من الصغير للكبير</b>.
        والعميل يرى «اشتريته من قبل» في الصفحة الرئيسية. البحث سنتناوله منفصلاً.
      </div>
      <div className="row" style={{ margin: "10px 0" }}>{tab("boost", "⬆ رفع لفوق")}{tab("sort", "الماركة والحجم")}</div>

      {t === "boost" ? (
        <>
          <form action={addBoost} className="card">
            <h2>ارفع منتج أو ماركة لفوق</h2>
            <div className="row" style={{ alignItems: "end" }}>
              <label className="fld">النوع<select name="kind" defaultValue="pin">{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="fld" style={{ minWidth: 280 }}>الصنف أو الماركة<select name="what" required defaultValue="">
                <option value="" disabled>اختار…</option>
                <optgroup label="شركة كاملة (كل ماركاتها بكل منتجاتها)">{[...new Set(B.filter((b) => !b.generic).map((b) => (b.company as string | null) || (b.name as string)))].sort().map((c) => <option key={`c${c}`} value={`c:${encodeURIComponent(c)}`}>شركة: {c}</option>)}</optgroup>
                <optgroup label="ماركة كاملة">{B.filter((b) => !b.generic).map((b) => <option key={`b${b.id}`} value={`b:${b.id}`}>ماركة: {b.name}</option>)}</optgroup>
                <optgroup label="صنف">{I.map((i) => <option key={`i${i.id}`} value={`i:${i.id}`}>{i.name}{i.code ? ` (${i.code})` : ""}</option>)}</optgroup>
              </select></label>
              <label className="fld">أين<select name="family" defaultValue=""><option value="">كل الأقسام + «مختارات» في الرئيسية</option>{F.map((f) => <option key={f.id} value={f.id}>{f.parent_id ? `— ${f.name}` : f.name}</option>)}</select></label>
              <label className="fld">الترتيب (1 = الأول)<input name="rank" type="number" min={1} defaultValue={1} style={{ width: 80 }} /></label>
              <label className="fld">من<input name="from" type="date" /></label>
              <label className="fld">حتى<input name="to" type="date" /></label>
            </div>
            <div className="row" style={{ alignItems: "end" }}>
              <label className="fld">الشركة (لمكان العرض)<input name="company" placeholder="مثلاً: دومتي" /></label>
              <label className="fld">المبلغ (ج)<input name="amount" type="number" min={0} style={{ width: 110 }} /></label>
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="badge" defaultChecked /> يظهر عليه «مميّز» (لمكان العرض)</label>
              <label className="fld" style={{ flex: 1 }}>ملاحظة<input name="note" /></label>
              <button className="btn pri">+ ارفع</button>
            </div>
          </form>
          <div className="card" style={{ overflowX: "auto" }}>
            <h2>المرفوع لفوق</h2>
            <table><thead><tr><th>الصنف / الماركة</th><th>النوع</th><th>أين</th><th>الترتيب</th><th>المدة</th><th>الشركة · المبلغ</th><th>الحالة</th><th></th></tr></thead>
              <tbody>{(boosts ?? []).map((b) => (
                <tr key={b.id} style={!live(b) ? { opacity: 0.55 } : undefined}>
                  <td><b>{b.item_id ? IN.get(b.item_id) ?? `#${b.item_id}` : b.owner ? `شركة: ${b.owner}` : `ماركة: ${BN.get(b.brand_id) ?? ""}`}</b>{b.note && <div className="muted">{b.note}</div>}</td>
                  <td>{KIND[b.kind]}{b.kind === "sponsor" && b.show_badge ? " · «مميّز»" : ""}</td>
                  <td>{b.family_id ? FN.get(b.family_id) : "كل حتة"}</td>
                  <td className="num">{b.rank}</td>
                  <td className="num" style={{ fontSize: 12 }}>{new Date(b.starts_at).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" })} → {b.ends_at ? new Date(b.ends_at).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }) : "مفتوح"}</td>
                  <td>{b.company ?? ""}{b.amount ? ` · ${Number(b.amount).toLocaleString("en")} ج` : ""}</td>
                  <td>{live(b) ? <span style={{ color: "var(--good)", fontWeight: 700 }}>شغال</span> : b.active ? "في الانتظار / انتهى" : "متوقف"}</td>
                  <td><form action={toggleBoost}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="active" value={b.active ? "0" : "1"} /><button className="btn" style={{ height: 30 }}>{b.active ? "وقّف" : "شغّل"}</button></form></td>
                </tr>))}
                {!boosts?.length && <tr><td colSpan={8} className="muted">لا يوجد شيء بعد</td></tr>}</tbody></table>
          </div>
          <div className="card">
            <h2>ترتيب الماركات الآن (بالمبيعات)</h2>
            <div className="row" style={{ gap: 6 }}>{[...brandNet.entries()].filter(([id]) => !B.find((b) => b.id === id)?.generic).sort((a, b) => b[1] - a[1]).map(([id, v], k) => <span key={id} className="btn" style={{ height: 30, display: "inline-grid", placeItems: "center" }}>{k + 1}. {BN.get(id)} <span className="muted num">&nbsp;{Math.round(v).toLocaleString("en")} ج</span></span>)}</div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>لا توجد مبيعات كافية بعد؟ الماركات التي ليس لها مبيعات تتساوى وتُرتَّب بالاسم.</div>
          </div>
          <details className="card">
            <summary><b>الماركات والشركات</b> <span className="muted">— كل ماركة تابعة لأي شركة (لاستخدام «رفع شركة كاملة»)</span></summary>
            <table><tbody>{B.filter((b) => !b.generic).map((b) => (
              <tr key={b.id}><td style={{ padding: 0 }}><form action={saveCompany} className="row" style={{ gap: 6, padding: "4px 8px", flexWrap: "nowrap" }}>
                <input type="hidden" name="id" value={b.id} /><b style={{ width: 140 }}>{b.name}</b>
                <input name="company" defaultValue={(b.company as string | null) ?? ""} placeholder={`الشركة (فارغ = ${b.name})`} style={{ width: 220, height: 32 }} />
                <button className="btn" style={{ height: 32 }}>حفظ</button>
              </form></td></tr>))}</tbody></table>
          </details>
        </>
      ) : (
        <>
          <form className="card row" style={{ alignItems: "end" }}>
            <input type="hidden" name="t" value="sort" />
            <label className="fld">بحث<input name="q" defaultValue={q} placeholder="اسم أو كود" /></label>
            <label className="fld">اعرض<select name="only" defaultValue={sp.only ?? ""}><option value="">كل أصناف السوبر ماركت</option><option value="missing">من غير ماركة أو حجم</option></select></label>
            <button className="btn">اعرض</button>
            <span className="muted" style={{ fontSize: 12.5 }}>النظام يستخرج الماركة والمنتج والحجم من الاسم تلقائياً. صحّح الخطأ — والمعدَّل يدوياً لا يتغيّر عند تغيّر الاسم.</span>
          </form>
          <div className="card" style={{ overflowX: "auto" }}>
            <table><thead><tr><th>الصنف</th><th>الماركة</th><th>المنتج (الذي يُجمَّع به)</th><th>الحجم</th><th></th></tr></thead>
              <tbody>{rows.slice(0, 400).map((i) => (
                <tr key={i.id}><td colSpan={5} style={{ padding: 0 }}>
                  <form action={saveSort} className="row" style={{ gap: 6, padding: "6px 8px", flexWrap: "nowrap", alignItems: "center" }}>
                    <input type="hidden" name="id" value={i.id} />
                    <span style={{ width: 260 }}><b>{i.name}</b>{i.sort_manual && <span className="muted"> · باليد</span>}</span>
                    <input name="brand" list="brands" defaultValue={i.brand_id ? BN.get(i.brand_id) ?? "" : ""} style={{ width: 130, height: 32 }} />
                    <input name="line" defaultValue={i.line_key ?? ""} style={{ width: 200, height: 32 }} />
                    <input name="size" defaultValue={sizeTxt(i.size_q, i.size_u)} placeholder="250 جم / 1 كيلو / 8 ق / بالوزن" style={{ width: 150, height: 32 }} />
                    <button className="btn" style={{ height: 32 }}>حفظ</button>
                    {i.sort_manual && <button className="btn" name="auto" value="1" style={{ height: 32 }}>رجّعه أوتوماتيك</button>}
                  </form>
                </td></tr>))}</tbody></table>
            <datalist id="brands">{B.map((b) => <option key={b.id} value={b.name} />)}</datalist>
            {rows.length > 400 && <div className="muted">يعرض أول 400 — ابحث بالاسم.</div>}
          </div>
        </>
      )}
    </>
  );
}
