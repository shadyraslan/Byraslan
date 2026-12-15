import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee } from "@/lib/perms";
import Card from "./Card";

const PER = 40;

/** صور من جوجل بإيد الموظف: لكل صنف من غير صورة زرار يفتح صور جوجل، والموظف يلزق الصورة اللي اختارها.
 *  الصورة بتتظبط لوحدها (مربع أبيض والمنتج في النص) وتظهر في التطبيق على طول. */
export default async function GooglePhotos({ searchParams }: { searchParams: Promise<{ fam?: string; p?: string; skipped?: string; recent?: string; q?: string }> }) {
  const me = await getMe();
  if (!canSee(me, "items.edit")) redirect("/items");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.p) || 1);
  const skipped = sp.skipped === "1";
  const recent = sp.recent === "1";
  const term = (sp.q ?? "").trim();
  const all = !!term || recent;
  const sb = await supabaseServer();
  const { data: F } = await sb.from("families").select("id,name,parent_id,sort").order("sort");
  const tops = (F ?? []).filter((f) => !f.parent_id && (f.sort ?? 0) < 900);
  const fam = Number(sp.fam) || null;
  const famIds = fam ? (F ?? []).filter((f) => f.id === fam || f.parent_id === fam).map((f) => f.id) : null;
  const fname = new Map((F ?? []).map((f) => [f.id, f.name]));

  let q = sb.from("items").select("id,name,family_id,photo", { count: "exact" }).eq("active", true).is("deleted_at", null);
  if (!term) q = q.eq("arm", "market");
  if (term) {
    if (/^\d{4,}$/.test(term)) {
      const { data: B } = await sb.from("item_barcodes").select("item_id").eq("code", term);
      const ids = (B ?? []).map((b) => b.item_id);
      q = ids.length ? q.or(`code.eq.${term},id.in.(${ids.join(",")})`) : q.eq("code", term);
    } else for (const w of term.split(/\s+/)) q = q.ilike("name", `%${w}%`);
  } else if (recent) q = q.eq("photo_source", "manual");
  else {
    q = q.is("photo", null);
    q = skipped ? q.eq("photo_source", "manual:none") : q.or("photo_source.is.null,photo_source.neq.manual:none");
  }
  if (famIds) q = q.in("family_id", famIds);
  q = term ? q.order("name") : recent ? q.order("photo_normalized_at", { ascending: false, nullsFirst: false }) : q.order("family_id").order("id");
  const { data: I, count } = await q.range((page - 1) * PER, page * PER - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER));
  const link = (o: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    const v: Record<string, string | number | null> = { fam: fam ?? null, p: page, skipped: skipped ? 1 : null, recent: recent ? 1 : null, q: term || null, ...o };
    for (const [k, x] of Object.entries(v)) if (x != null && String(x) !== "" && !(k === "p" && Number(x) === 1)) u.set(k, String(x));
    return `/items/google${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <div className="top"><h1>صور الأصناف</h1><Link className="btn ghost" href="/items/photos">مراجعة الصور</Link></div>
      <form className="row" style={{ gap: 8, margin: "4px 0 8px" }}>
        <input name="q" defaultValue={term} placeholder="دوّر على أي صنف بالاسم أو الباركود — تضيف أو تغيّر أو تمسح صورته" style={{ flex: 1, minWidth: 0 }} />
        <button className="btn">دوّر</button>
        {term && <Link className="btn ghost" href="/items/google">إلغاء</Link>}
      </form>
      <div className="card muted" style={{ fontSize: 13.5, lineHeight: 1.8 }}>
        {term ? <>نتيجة البحث: <b className="num">{count ?? 0}</b> صنف. ما له صورة يمكنك تغييرها أو حذفها، وما ليس له يمكنك إضافتها.<br /></> : recent ? <>الصور المضافة يدوياً (<b className="num">{count ?? 0}</b>)، الأحدث أولاً. إذا كانت الصورة خاطئة اضغط «غيّر الصورة» أو «امسحها».<br /></> : <>متبقٍ <b className="num">{count ?? 0}</b> صنف من غير صورة{skipped ? " (المعلَّم عليها «لم أجد»)" : ""}. إذا رفعت صورة خاطئة: «الصور المضافة» بالأسفل.</>}
        <b>من الموبايل:</b> اضغط «ابحث في جوجل» (يفتح صفحة جديدة) ← افتح صورة على خلفية بيضاء وبدون علامة مائية وبنفس الحجم والطعم ← اضغط عليها مطوّلاً ← «تنزيل الصورة» ← ارجع لهذه الصفحة واضغط «ارفع الصورة التي نزّلتها».
        <br /><b>من الكمبيوتر:</b> كليك يمين على الصورة ← «نسخ الصورة» ← اضغط «الصق».
        الصورة تُضبط تلقائياً (خلفية بيضاء والمنتج في المنتصف) وتظهر في التطبيق فوراً.
      </div>
      <div className="row" style={{ gap: 8, margin: "8px 0", flexWrap: "wrap" }}>
        <Link className={`btn sm ${!fam ? "" : "ghost"}`} href={link({ fam: null, p: 1 })}>كل الأقسام</Link>
        {tops.map((t) => <Link key={t.id} className={`btn sm ${fam === t.id ? "" : "ghost"}`} href={link({ fam: t.id, p: 1 })}>{t.name}</Link>)}
        <Link className={`btn sm ${recent ? "" : "ghost"}`} href={link({ recent: recent ? null : 1, skipped: null, p: 1 })}>{recent ? "← رجوع للقايمة" : "🖼️ الصور المضافة (غيّر أو امسح)"}</Link>
        <Link className={`btn sm ${skipped ? "" : "ghost"}`} href={link({ skipped: skipped ? null : 1, recent: null, p: 1 })}>{skipped ? "← رجوع للقايمة" : "أصناف لم نجد لها صورة"}</Link>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,230px),1fr))", gap: 10 }}>
        {(I ?? []).map((i) => <Card key={i.id} id={i.id} name={i.name} cur={all ? i.photo : null} fam={i.family_id ? fname.get(i.family_id) ?? null : null} />)}
      </div>
      {!I?.length && <div className="card muted">لا توجد أصناف بدون صورة هنا 👌</div>}
      {pages > 1 && (
        <div className="row" style={{ gap: 8, margin: "12px 0", alignItems: "center" }}>
          {page > 1 && <Link className="btn sm ghost" href={link({ p: page - 1 })}>السابقة</Link>}
          <span className="muted num">{page} / {pages}</span>
          {page < pages && <Link className="btn sm" href={link({ p: page + 1 })}>الجاية</Link>}
        </div>
      )}
    </>
  );
}
