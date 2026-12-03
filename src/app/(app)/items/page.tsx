import Link from "next/link";
import SuggestInput from "@/components/SuggestInput";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { addFamily, addItem, updateFamily, updateItem, deleteFamily, moveFamily } from "./actions";
import FamImage from "./FamImage";

const KIND: Record<string, string> = { product: "منتج نهائي", semi: "نص مصنع", raw: "خامة", mix: "خلطة", pack: "تغليف" };

const ARM: Record<string, string> = { rostos: "روستو", market: "رسلان ماركت", oricci: "أوريتشي" };

const TABS: [string, string][] = [["", "الكل"], ["products", "منتجات"], ["raw", "خامات"], ["market", "منتجات سوبر ماركت"]];

export default async function Items({ searchParams }: { searchParams: Promise<{ q?: string; arm?: string; t?: string; msg?: string }> }) {
  const { q = "", arm = "", t = "", msg = "" } = await searchParams;
  const me = await getMe();
  const sb = await supabaseServer();
  let iq = sb.from("items").select("id,name,arm,unit,family_id,tags,active,kind,scale_plu,shelf_days,icon,code,photo,item_barcodes(code)").is("deleted_at", null).order("name").limit(300);
  if (arm) iq = iq.eq("arm", arm);
  // التقسيم: منتجات (روستوز) / خامات (خامة، نص مصنع، خلطة، تغليف) / سوبر ماركت
  if (t === "products") iq = iq.eq("kind", "product").neq("arm", "market");
  else if (t === "raw") iq = iq.in("kind", ["raw", "semi", "mix", "pack"]);
  else if (t === "market") iq = iq.eq("arm", "market");
  if (q) iq = iq.or(`name.ilike.%${q}%,code.eq.${q.replace(/[,()]/g, "")},tags.cs.{${q.replace(/[{},#]/g, "")}}`);
  const [{ data: fams }, { data: items }, { data: stk }] = await Promise.all([sb.from("families").select("id,name,parent_id,arm,tag,icon,color,sort,image").order("sort").order("name"), iq, sb.from("stock_by_location").select("item_id,qty,boxes")]);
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
  const tops = (fams ?? []).filter((f) => !f.parent_id);
  // ترتيب العائلات: كل قسم رئيسي وتحته الأقسام الفرعية بتاعته
  const ordered = [...tops.flatMap((g) => [g, ...(fams ?? []).filter((f) => f.parent_id === g.id)]), ...(fams ?? []).filter((f) => f.parent_id && !tops.some((g) => g.id === f.parent_id))];
  return (
    <>
      {msg && <div className={msg.startsWith("❌") ? "badmsg" : "okmsg"} style={{ marginBottom: 8 }}>{msg}</div>}
      <div className="top"><h1>الأصناف والعائلات</h1><a className="btn pri" href="/items/import" style={{ display: "inline-grid", placeItems: "center" }}>⬆⬇ إكسل: نزّل / ارفع الأصناف والأسعار</a></div>
      <div className="row" style={{ marginBottom: 10 }}>{TABS.map(([k, l]) => <Link key={k} href={`/items?t=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={t === k ? "btn pri" : "btn"} style={{ display: "inline-grid", placeItems: "center" }}>{l}</Link>)}<Link className="btn" href="/stock/low" style={{ display: "inline-grid", placeItems: "center", marginInlineStart: "auto" }}>النواقص</Link><Link className="btn" href="/stock/expiry" style={{ display: "inline-grid", placeItems: "center" }}>الصلاحية</Link></div>
      <form className="card row">
        <input type="hidden" name="t" value={t} />
        <label className="fld">بحث (اسم أو كود أو #هاشتاج)<SuggestInput name="q" kind="item" defaultValue={q} /></label>
        <label className="fld">الذراع<select name="arm" defaultValue={arm}><option value="">الكل</option>{Object.entries(ARM).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <button className="btn">اعرض</button>
      </form>
      <div className="card" style={{ overflowX: "auto" }}>
        <h2>العائلات في التطبيق</h2>
        <div className="muted" style={{ fontSize: 13 }}>العائلة الرئيسية بتظهر قسم في التطبيق بالأيقونة واللون دول وبالترتيب ده. الصنف بيظهر للعميل بس لو ليه <a href="/prices?ch=app"><b>سعر أونلاين</b></a> في الفرع.</div>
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
      <div className="card">
        <table>
          <thead><tr><th>الصنف</th><th>الكود · الباركود</th><th>الرصيد · أطباق</th><th>الذراع</th><th>النوع</th><th>العائلة</th><th>هاشتاجز</th><th>أيقونة · كود الميزان · الصلاحية</th></tr></thead>
          <tbody>
            {(items ?? []).map((i) => (
              <tr key={i.id}><td>{i.icon} <Link href={`/items/${i.id}`}><b>{i.name}</b></Link>{(i.tags ?? []).includes("demo") && <span className="muted" style={{ fontSize: 11 }}> · تجربة</span>} <span className="muted" style={{ fontSize: 12 }}>{i.unit}</span>{!i.photo && <span className="muted" style={{ fontSize: 11 }}> · مالوش صورة</span>}</td>
                <td className="num" dir="ltr" style={{ fontSize: 12.5, textAlign: "start" }}>{i.code ? <b>{i.code}</b> : <span className="muted">—</span>}{((i.item_barcodes ?? []) as { code: string }[]).length ? <div className="muted">{((i.item_barcodes ?? []) as { code: string }[]).map((b) => b.code).join(" · ")}</div> : null}</td>
                <td className="num"><Link href={`/items/${i.id}`}>{Math.round((ST.get(i.id)?.q ?? 0) * 100) / 100}{ST.get(i.id)?.b ? ` · ${ST.get(i.id)?.b} طبق` : ""}</Link></td><td>{ARM[i.arm] ?? i.arm}</td><td>{KIND[i.kind] ?? i.kind}</td><td>{fName(i.family_id)}</td><td className="muted">{(i.tags ?? []).map((t: string) => "#" + t).join(" ")}</td>
                <td>{edit ? (
                  <form action={updateItem} className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={i.id} />
                    <input name="icon" defaultValue={i.icon ?? ""} placeholder="🛒" title="أيقونة الصنف في التطبيق" style={{ width: 46, height: 34, textAlign: "center" }} />
                    <input name="scale_plu" defaultValue={i.scale_plu ?? ""} placeholder="PLU" inputMode="numeric" dir="ltr" style={{ width: 80, height: 34 }} />
                    <input name="shelf_days" defaultValue={i.shelf_days ?? ""} placeholder="أيام" inputMode="numeric" style={{ width: 60, height: 34 }} />
                    <button className="btn" style={{ height: 34 }}>حفظ</button>
                  </form>) : <span className="num">{i.scale_plu ?? "—"} · {i.shelf_days ?? "—"} يوم</span>}</td></tr>
            ))}
            {!items?.length && <tr><td colSpan={8} className="muted">مفيش أصناف لسه</td></tr>}
          </tbody>
        </table>
      </div>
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
