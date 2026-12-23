import { fetchAll } from "@/lib/fetchAll";
import Link from "next/link";
import ItemsTable, { type IRow } from "./ItemsTable";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { addFamily, addItem, updateFamily, updateItem, deleteFamily, moveFamily } from "./actions";
import FamImage from "./FamImage";
import PhotoCard from "./google/Card";

async function ItemCards({ famIds, q, arm, t, page, base }: { famIds: number[] | null; q: string; arm: string; t: string; page: number; base: string }) {
  const PER = 120;
  const sb = await supabaseServer();
  let iq = sb.from("items").select("id,name,unit,photo,code,active", { count: "exact" }).is("deleted_at", null).order("name").order("id");
  if (famIds) iq = iq.in("family_id", famIds);
  if (arm) iq = iq.eq("arm", arm);
  if (t === "products") iq = iq.eq("kind", "product").neq("arm", "market");
  else if (t === "raw") iq = iq.in("kind", ["raw", "semi", "mix", "pack"]);
  else if (t === "market") iq = iq.eq("arm", "market");
  for (const w of q.trim().split(/\s+/).filter(Boolean)) iq = /^\d{4,}$/.test(w) ? iq.eq("code", w) : iq.ilike("name", `%${w.replace(/[%_,()]/g, "")}%`);
  const { data: I, count } = await iq.range((page - 1) * PER, page * PER - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER));
  const pl = (n: number) => `${base}${base.includes("?") ? "&" : "?"}${new URLSearchParams({ ...(q ? { q } : {}), p: String(n) })}`;
  return (
    <>
      <div className="muted" style={{ margin: "6px 0" }}><b className="num">{count ?? 0}</b> صنف</div>
      <div className="itemgrid">
        {(I ?? []).map((i) => (
          <div key={i.id} style={{ opacity: i.active ? 1 : 0.6 }}>
            <PhotoCard id={i.id} name={i.name} fam={null} cur={i.photo} href={`/items/${i.id}`} sub={`${i.code ?? ""} · ${i.unit}${i.active ? "" : " · واقف"}`} />
          </div>
        ))}
      </div>
      {!I?.length && <div className="card muted">لا توجد أصناف هنا</div>}
      {pages > 1 && (
        <div className="row" style={{ gap: 8, margin: "12px 0", alignItems: "center" }}>
          {page > 1 && <Link className="btn sm ghost" href={pl(page - 1)}>السابقة</Link>}
          <span className="muted num">{page} / {pages}</span>
          {page < pages && <Link className="btn sm" href={pl(page + 1)}>الجاية</Link>}
        </div>
      )}
    </>
  );
}

const KIND: Record<string, string> = { product: "منتج نهائي", semi: "نص مصنع", raw: "خامة", mix: "خلطة", pack: "تغليف" };

const ARM: Record<string, string> = { rostos: "روستو", market: "رسلان ماركت", oricci: "أوريتشي" };

const TABS: [string, string][] = [["", "الكل"], ["products", "منتجات"], ["raw", "خامات"], ["market", "منتجات سوبر ماركت"]];

export default async function Items({ searchParams }: { searchParams: Promise<{ q?: string; arm?: string; t?: string; msg?: string; v?: string; fam?: string; p?: string }> }) {
  const { q = "", arm = "", t = "", msg = "", v = "", fam: famP = "", p: pP = "" } = await searchParams;
  const table = v === "table";
  const me = await getMe();
  const sb = await supabaseServer();
  // الأصناف بقت كتير (أكتر من ١٥ ألف): من غير بحث بنجيب أول CAP بس، والبحث بيتعمل في الداتابيز
  const CAP = 1500;
  const ws = q.trim().split(/\s+/).filter(Boolean);
  const digits = /^\d{4,}$/.test(q.trim()) ? q.trim() : null;
  const byCode = digits ? ((await sb.from("item_barcodes").select("item_id").eq("code", digits)).data ?? []).map((x) => Number(x.item_id)) : [];
  const page = (from: number) => {
    let iq = sb.from("items").select("id,name,arm,unit,family_id,tags,active,kind,scale_plu,shelf_days,icon,code,photo,item_barcodes(code)").is("deleted_at", null).order("name").order("id").range(from, from + 999);
    if (arm) iq = iq.eq("arm", arm);
    // التقسيم: منتجات (روستوز) / خامات (خامة، نص مصنع، خلطة، تغليف) / سوبر ماركت
    if (t === "products") iq = iq.eq("kind", "product").neq("arm", "market");
    else if (t === "raw") iq = iq.in("kind", ["raw", "semi", "mix", "pack"]);
    else if (t === "market") iq = iq.eq("arm", "market");
    if (digits) iq = iq.or(`code.eq.${digits}${byCode.length ? `,id.in.(${byCode.join(",")})` : ""}`);
    else for (const w of ws) iq = w.startsWith("#") ? iq.contains("tags", [w.slice(1)]) : iq.ilike("name", `%${w.replace(/[%_,()]/g, "")}%`);
    return iq;
  };
  const loadAll = async () => {
    const out: NonNullable<Awaited<ReturnType<typeof page>>["data"]> = [];
    const max = ws.length ? 6000 : CAP;
    for (let from = 0; from < max; from += 1000) { const { data } = await page(from); out.push(...(data ?? [])); if ((data ?? []).length < 1000) break; }
    return out.slice(0, max);
  };
  const [{ data: fams }, items, { data: stk }, { data: isup }] = await Promise.all([sb.from("families").select("id,name,parent_id,arm,tag,icon,color,sort,image").order("sort").order("name"), table ? loadAll() : Promise.resolve([] as Awaited<ReturnType<typeof loadAll>>), fetchAll((a, b) => sb.from("stock_by_location").select("item_id,qty,boxes").order("item_id").order("location_id").range(a, b)), fetchAll((a, b) => sb.from("item_suppliers").select("item_id").order("item_id").range(a, b))]);
  const BOUGHT = new Set((isup ?? []).map((x) => Number(x.item_id)));
  const ST = new Map<number, { q: number; b: number }>();
  for (const r of stk ?? []) { const x = ST.get(r.item_id as number) ?? { q: 0, b: 0 }; x.q += Number(r.qty); x.b += Number(r.boxes); ST.set(r.item_id as number, x); }
  const fName = (id: number | null) => {
    const f = (fams ?? []).find((x) => x.id === id);
    if (!f) return "—";
    const p = (fams ?? []).find((x) => x.id === f.parent_id);
    return p ? `${p.name} ← ${f.name}` : f.name;
  };
  const edit = can(me, "items.edit");
  const del = can(me, "items.delete");
  const { data: ap } = await sb.rpc("items_approver");
  const approver = !!me && ap === me.id;
  const quick = approver || can(me, "items.quick");
  const tops = (fams ?? []).filter((f) => !f.parent_id);
  // ترتيب العائلات: كل قسم رئيسي وتحته الأقسام الفرعية بتاعته
  const ordered = [...tops.flatMap((g) => [g, ...(fams ?? []).filter((f) => f.parent_id === g.id)]), ...(fams ?? []).filter((f) => f.parent_id && !tops.some((g) => g.id === f.parent_id))];
  return (
    <>
      {msg && <div className={msg.startsWith("❌") ? "badmsg" : "okmsg"} style={{ marginBottom: 8 }}>{msg}</div>}
      <div className="top"><h1>الأصناف والعائلات</h1><a className="btn pri" href="/items/import" style={{ display: "inline-grid", placeItems: "center" }}>⬆⬇ إكسل: نزّل / ارفع الأصناف والأسعار</a></div>
      <div className="row" style={{ marginBottom: 10 }}>{TABS.map(([k, l]) => <Link key={k} href={`/items?t=${k}${arm ? `&arm=${arm}` : ""}`} className={t === k ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>{l}</Link>)}<Link className="btn" href="/stock/low" style={{ display: "inline-grid", placeItems: "center", marginInlineStart: "auto" }}>النواقص</Link><Link className="btn" href="/stock/expiry" style={{ display: "inline-grid", placeItems: "center" }}>الصلاحية</Link></div>
      <div className="row" style={{ marginBottom: 10, gap: 6 }}>{[["", "كل الأذرع"], ...Object.entries(ARM)].map(([k, n]) => <Link key={k} href={`/items?${new URLSearchParams({ ...(t ? { t } : {}), ...(k ? { arm: k } : {}) })}`} className={arm === k ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>{n}</Link>)}</div>
      <div className="row" style={{ marginBottom: 10, gap: 6 }}>
        <Link href={`/items?${new URLSearchParams({ ...(t ? { t } : {}), ...(arm ? { arm } : {}) })}`} className={!table ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>🖼️ بالصور والأقسام</Link>
        <Link href={`/items?${new URLSearchParams({ v: "table", ...(t ? { t } : {}), ...(arm ? { arm } : {}) })}`} className={table ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>☰ جدول وتعديل العائلات</Link>
      </div>
      {!table && (() => {
        // نفس طريقة «صور الأصناف»: الأقسام فوق بصورها، ولما تدوس على قسم تيجي أصنافه بالصور
        const famId = Number(famP) || null;
        const cur = (fams ?? []).find((f) => f.id === famId) ?? null;
        const top = cur ? (cur.parent_id ? (fams ?? []).find((f) => f.id === cur.parent_id) ?? cur : cur) : null;
        const subs = top ? (fams ?? []).filter((f) => f.parent_id === top.id) : [];
        const shown = tops.filter((f) => (!arm || f.arm === arm) && (f.sort ?? 0) < 900);
        const href = (o: Record<string, string>) => `/items?${new URLSearchParams({ ...(t ? { t } : {}), ...(arm ? { arm } : {}), ...o })}`;
        return (
          <>
            <div className={top ? "famgrid strip" : "famgrid"}>
              {shown.map((f) => (
                <Link key={f.id} href={href({ fam: String(f.id) })} className={top?.id === f.id ? "famtile on" : "famtile"}>
                  <span className="famimg" style={{ background: f.color ?? "#FFF5F0" }}>{f.image ? <img src={f.image} alt="" loading="lazy" /> : <span style={{ fontSize: 30 }}>{f.icon ?? "🛒"}</span>}</span>
                  <b>{f.name}</b>
                </Link>
              ))}
            </div>
            {top && (
              <div className="row" style={{ gap: 6, margin: "10px 0", flexWrap: "wrap" }}>
                <Link className={cur?.id === top.id ? "btn sm" : "btn sm ghost"} href={href({ fam: String(top.id) })}>كل {top.name}</Link>
                {subs.map((f) => <Link key={f.id} className={cur?.id === f.id ? "btn sm" : "btn sm ghost"} href={href({ fam: String(f.id) })}>{f.name}</Link>)}
              </div>
            )}
            {(cur || ws.length) ? <ItemCards famIds={cur ? (top && cur.id === top.id ? [top.id, ...subs.map((x) => x.id)] : [cur.id]) : null} q={q} arm={arm} t={t} page={Math.max(1, Number(pP) || 1)} base={href(cur ? { fam: String(cur.id) } : {})} /> : <div className="card muted">اختر قسماً من الأعلى لترى أصنافه بالصور، أو ابحث بالاسم من الأسفل.</div>}
            <form className="row" style={{ gap: 8, margin: "10px 0" }}>
              {t && <input type="hidden" name="t" value={t} />}{arm && <input type="hidden" name="arm" value={arm} />}
              <input name="q" defaultValue={q} placeholder="دوّر على صنف بالاسم أو الكود أو الباركود" style={{ flex: 1, minWidth: 0 }} />
              <button className="btn">دوّر</button>
            </form>
          </>
        );
      })()}
      {table && <>
      <div className="card" style={{ overflowX: "auto" }}>
        <h2>العائلات في التطبيق</h2>
        <div className="muted" style={{ fontSize: 13 }}>العائلة الرئيسية تظهر كقسم في التطبيق بهذه الأيقونة وهذا اللون وبهذا الترتيب. الصنف يظهر للعميل فقط إذا كان له <a href="/prices?ch=app"><b>سعر أونلاين</b></a> في الفرع.</div>
        <table>
          <thead><tr><th>القسم (الرئيسي بالخط التقيل، والفرعي تحته)</th></tr></thead>
          <tbody>
            {ordered.map((f) => (
              <tr key={f.id}>
                <td style={{ padding: 0 }}>
                  {edit ? (
                    <div className="row" style={{ gap: 6, padding: "6px 8px", paddingInlineStart: f.parent_id ? 28 : 8, flexWrap: "wrap", alignItems: "center" }}>
                      <form action={updateFamily} className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <input type="hidden" name="id" value={f.id} />
                        <input name="name" defaultValue={f.name} style={{ width: 190, height: 34, fontWeight: f.parent_id ? 400 : 700 }} />
                        <span className="muted" style={{ width: 90 }}>{ARM[f.arm] ?? f.arm}{f.tag === "demo" ? " · تجربة" : ""}</span>
<FamImage id={f.id} image={f.image ?? null} />
                        <input name="icon" defaultValue={f.icon ?? ""} style={{ width: 46, height: 34, textAlign: "center" }} />
                        <input name="color" type="color" defaultValue={f.color ?? "#FFF5F0"} style={{ width: 46, height: 34, padding: 2 }} />
                        <input name="sort" defaultValue={f.sort} dir="ltr" style={{ width: 56, height: 34 }} />
                        <button className="btn" style={{ height: 34 }}>حفظ</button>
                      </form>
                      <form action={moveFamily} className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                        <input type="hidden" name="id" value={f.id} />
                        <select name="parent" defaultValue={f.parent_id ?? ""} style={{ height: 34, width: 160 }} title="تحت أي قسم">
                          <option value="">قسم رئيسي</option>
                          {tops.filter((g) => g.id !== f.id && g.arm === f.arm).map((g) => <option key={g.id} value={g.id}>تحت: {g.name}</option>)}
                        </select>
                        <button className="btn" style={{ height: 34 }}>انقل</button>
                      </form>
                      {del && (
                        <details>
                          <summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>🗑 حذف</summary>
                          <form action={deleteFamily} className="row" style={{ gap: 4, marginTop: 4 }}>
                            <input type="hidden" name="id" value={f.id} /><input type="hidden" name="name" value={f.name} />
                            <select name="to" style={{ height: 34, width: 190 }}><option value="">أصنافها تبقى من غير قسم</option>{(fams ?? []).filter((g) => g.id !== f.id && g.arm === f.arm).map((g) => <option key={g.id} value={g.id}>انقل أصنافها لـ {g.name}</option>)}</select>
                            <button className="btn" style={{ height: 34, color: "var(--bad)" }}>احذف «{f.name}»</button>
                          </form>
                        </details>
                      )}
                    </div>
                  ) : <div style={{ padding: 8, paddingInlineStart: f.parent_id ? 28 : 8 }}>{f.icon} {f.name}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ItemsTable quick={quick} approver={approver} q0={q} capped={!ws.length && items.length >= CAP} edit={edit} ARM={ARM} KIND={KIND} rows={items.map((i): IRow => ({
        id: i.id, name: i.name, icon: i.icon, unit: i.unit, demo: (i.tags ?? []).includes("demo"), photo: !!i.photo, code: i.code,
        barcodes: ((i.item_barcodes ?? []) as { code: string }[]).map((b) => b.code), qty: ST.get(i.id)?.q ?? 0, boxes: ST.get(i.id)?.b ?? 0,
        arm: i.arm, kind: i.kind, family: fName(i.family_id), bought: BOUGHT.has(i.id), tags: i.tags ?? [], plu: i.scale_plu == null ? null : String(i.scale_plu), shelf: i.shelf_days == null ? null : Number(i.shelf_days),
      }))} />
      </>}
      {edit && (
        <div className="grid2">
          <form action={addItem} className="card">
            <h2>صنف جديد</h2>
            <div className="row">
              <label className="fld">الاسم<input name="name" required /></label>
              <label className="fld">الذراع<select name="arm">{Object.entries(ARM).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
              <label className="fld">الوحدة<select name="unit"><option>كجم</option><option>قطعة</option><option>علبة</option><option>لتر</option></select></label>
              <label className="fld">النوع<select name="kind">{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
              <label className="fld">كود الميزان (PLU)<input name="scale_plu" inputMode="numeric" dir="ltr" style={{ width: 100 }} /></label>
              <label className="fld">الصلاحية (يوم)<input name="shelf_days" inputMode="numeric" style={{ width: 80 }} /></label>
              <label className="fld">العائلة<select name="family_id"><option value="">—</option>{(fams ?? []).map((f) => <option key={f.id} value={f.id}>{fName(f.id)}</option>)}</select></label>
              <label className="fld">هاشتاجز (بمسافة)<input name="tags" placeholder="ألبان فطار" /></label>
              <label className="fld">باركود<input name="barcode" dir="ltr" /></label>
              <label className="fld">أيقونة التطبيق<input name="icon" placeholder="🍗" style={{ width: 70, textAlign: "center" }} /></label>
              <button className="btn pri">ضيف</button>
            </div>
          </form>
          <form action={addFamily} className="card">
            <h2>عائلة / عائلة فرعية</h2>
            <div className="row">
              <label className="fld">الاسم<input name="name" required /></label>
              <label className="fld">الذراع<select name="arm">{Object.entries(ARM).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
              <label className="fld">تحت عائلة<select name="parent_id"><option value="">— رئيسية —</option>{(fams ?? []).filter((f) => !f.parent_id).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
              <label className="fld">هاشتاج العائلة<input name="tag" /></label>
              <label className="fld">أيقونة<input name="icon" placeholder="🥛" style={{ width: 70, textAlign: "center" }} /></label>
              <label className="fld">لون الخلفية<input name="color" type="color" defaultValue="#FFF5F0" style={{ width: 60, padding: 2 }} /></label>
              <button className="btn pri">ضيف</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
