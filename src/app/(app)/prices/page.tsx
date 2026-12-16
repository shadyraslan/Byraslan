import { supabaseServer } from "@/lib/supabase/server";
import Link from "next/link";
import { getMe, can } from "@/lib/perms";
import PriceGrid from "./PriceGrid";
import { copyDirectToApp } from "./actions";

const KIND: Record<string, string> = { raw: "خامة", semi: "نص مصنع" };
const PER = 150;

/** الأسعار: اختار القسم (أو دوّر)، وسعّر لكل فرع أو سعر موحّد لكل الفروع */
export default async function Prices({ searchParams }: { searchParams: Promise<{ ch?: string; fam?: string; q?: string; m?: string; p?: string; none?: string }> }) {
  const sp = await searchParams;
  const ch = sp.ch === "app" ? "app" : "direct";
  const mode = sp.m === "each" ? "each" : "one";
  const q = (sp.q ?? "").trim();
  const famId = Number(sp.fam) || null;
  const page = Math.max(1, Number(sp.p) || 1);
  const onlyNone = sp.none === "1";
  const me = await getMe();
  const sb = await supabaseServer();
  const href = (o: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const cur: Record<string, string | null> = { ch, m: mode, fam: famId ? String(famId) : null, q: q || null, none: onlyNone ? "1" : null, ...o };
    Object.entries(cur).forEach(([k, v]) => { if (v) u.set(k, v); });
    return `/prices?${u.toString()}`;
  };

  const [{ data: fams }, { data: locs }, { data: gaps }] = await Promise.all([
    sb.from("families").select("id,name,parent_id,icon,color,image,sort").order("sort").order("name"),
    sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop"]).order("sort"),
    sb.rpc("price_gaps", { p_channel: ch }),
  ]);
  const F = fams ?? [];
  const cur = F.find((f) => f.id === famId) ?? null;
  const top = cur ? (cur.parent_id ? F.find((f) => f.id === cur.parent_id) ?? cur : cur) : null;
  const subs = top ? F.filter((f) => f.parent_id === top.id) : [];
  const tops = F.filter((f) => !f.parent_id);
  const famIds = cur ? (top && cur.id === top.id ? [top.id, ...subs.map((x) => x.id)] : [cur.id]) : null;

  // الأصناف: بالقسم أو بالبحث (بالاسم أو الكود أو الباركود)، صفحة صفحة
  let items: { id: number; name: string; unit: string; kind: string }[] = [];
  let total = 0;
  if (onlyNone && !famIds && !q) {
    const { data: nn } = await sb.rpc("items_without_price", { p_channel: ch, p_offset: (page - 1) * PER, p_limit: PER });
    const r = (nn ?? { ids: [], total: 0 }) as { ids: number[]; total: number };
    total = r.total;
    if (r.ids.length) items = (((await sb.from("items").select("id,name,unit,kind").in("id", r.ids).order("name")).data ?? []) as typeof items);
  } else if (famIds || q) {
    let bcIds: number[] = [];
    if (q && /^\d{4,}$/.test(q)) bcIds = ((await sb.from("item_barcodes").select("item_id").eq("code", q)).data ?? []).map((x) => Number(x.item_id));
    let iq = sb.from("items").select("id,name,unit,kind", { count: "exact" }).eq("active", true).is("deleted_at", null).not("kind", "in", "(pack,mix)");
    if (famIds) iq = iq.or(`family_id.in.(${famIds.join(",")}),also_families.ov.{${famIds.join(",")}}`);
    if (q) iq = bcIds.length ? iq.or(`name.ilike.%${q.replace(/[%,()]/g, " ")}%,code.eq.${q},id.in.(${bcIds.join(",")})`) : iq.or(`name.ilike.%${q.replace(/[%,()]/g, " ")}%,code.eq.${q.replace(/[,()]/g, "")}`);
    const r = await iq.order("name").order("id").range((page - 1) * PER, page * PER - 1);
    items = (r.data ?? []) as typeof items; total = r.count ?? items.length;
  }
  // أسعار الأصناف الظاهرة بس (على دفعات)
  const prices: Record<string, number> = {};
  const ids = items.map((i) => i.id);
  for (let i = 0; i < ids.length; i += 100) {
    const { data: pr } = await sb.from("prices").select("item_id,location_id,price").eq("channel", ch).in("item_id", ids.slice(i, i + 100)).range(0, 4999);
    (pr ?? []).forEach((p) => { prices[`${p.item_id}|${p.location_id}`] = Number(p.price); });
  }
  const g = (gaps ?? {}) as { no_app?: number; no_price?: number };
  const pages = Math.max(1, Math.ceil(total / PER));

  return (
    <>
      <div className="top"><h1>أسعار البيع</h1><Link className="btn" href="/prices/changes" style={{ display: "inline-grid", placeItems: "center" }}>أسعار تغيّرت من الاستلام</Link></div>
      <div className="row" style={{ marginBottom: 10, gap: 8, flexWrap: "wrap" }}>
        {[["direct", "سعر الفرع (الكاشير)"], ["app", "سعر الأونلاين"]].map(([k, l]) => <Link key={k} href={href({ ch: k, p: null })} className={ch === k ? "btn pri" : "btn"}>{l}</Link>)}
        <span className="sp" />
        {[["one", "سعر موحّد لكل الفروع"], ["each", "سعر لكل فرع"]].map(([k, l]) => <Link key={k} href={href({ m: k })} className={mode === k ? "btn pri" : "btn"}>{l}</Link>)}
      </div>
      {((g.no_app ?? 0) > 0 || (g.no_price ?? 0) > 0) && (
        <div className="card" style={{ borderColor: "var(--y)", marginBottom: 12, display: "grid", gap: 8 }}>
          {(g.no_app ?? 0) > 0 && <div><b>{g.no_app} صنف</b> لها سعر فرع وليس لها سعر أونلاين — لن تظهر في التطبيق ولا في الحجوزات حتى يُوضع لها سعر أونلاين.</div>}
          {(g.no_price ?? 0) > 0 && <div><b>{g.no_price} صنف</b> ليس لها {ch === "app" ? "سعر أونلاين" : "سعر فرع"} في أي فرع. <Link href={href({ none: "1", fam: null, q: null, p: null })}>اعرضها وسعّرها</Link></div>}
          {(g.no_app ?? 0) > 0 && can(me, "prices.edit") && <form action={copyDirectToApp}><button className="btn pri">ضع سعر الفرع كسعر أونلاين للناقص</button></form>}
        </div>
      )}

      <form action="/prices" className="row" style={{ gap: 8, marginBottom: 10 }}>
        <input type="hidden" name="ch" value={ch} /><input type="hidden" name="m" value={mode} />
        {famId && <input type="hidden" name="fam" value={famId} />}
        <input name="q" defaultValue={q} placeholder={cur ? `ابحث داخل «${cur.name}» بالاسم أو الكود أو الباركود` : "ابحث بالاسم أو الكود أو الباركود في كل الأصناف"} style={{ maxWidth: 420, flex: 1 }} />
        <button className="btn pri">بحث</button>
        {(q || famId || onlyNone) && <Link className="btn" href={href({ q: null, fam: null, none: null, p: null })}>كل الأقسام</Link>}
      </form>

      <div className={top ? "famgrid strip" : "famgrid"}>
        {tops.map((f) => (
          <Link key={f.id} href={href({ fam: String(f.id), p: null, none: null })} className={top?.id === f.id ? "famtile on" : "famtile"}>
            <span className="famimg" style={{ background: f.color ?? "#FFF5F0" }}>{f.image ? <img src={f.image} alt="" loading="lazy" /> : <span style={{ fontSize: 30 }}>{f.icon ?? "🛒"}</span>}</span>
            <b>{f.name}</b>
          </Link>
        ))}
      </div>
      {top && subs.length > 0 && (
        <div className="row" style={{ gap: 6, margin: "10px 0", flexWrap: "wrap" }}>
          <Link className={cur?.id === top.id ? "btn sm" : "btn sm ghost"} href={href({ fam: String(top.id), p: null })}>كل {top.name}</Link>
          {subs.map((f) => <Link key={f.id} className={cur?.id === f.id ? "btn sm" : "btn sm ghost"} href={href({ fam: String(f.id), p: null })}>{f.name}</Link>)}
        </div>
      )}

      {!(famIds || q || onlyNone) ? (
        <div className="card muted">اختر قسماً من الأعلى لتسعير أصنافه، أو ابحث عن صنف.</div>
      ) : (
        <>
          <div className="muted" style={{ margin: "6px 0" }}>{total} صنف{pages > 1 ? ` · صفحة ${page} من ${pages}` : ""}{onlyNone ? " · بدون أي سعر" : ""}</div>
          <PriceGrid key={`${ch}|${mode}|${famId}|${q}|${page}`} mode={mode}
            items={items.map((i) => ({ id: Number(i.id), name: i.name + (KIND[i.kind] ? ` (${KIND[i.kind]})` : ""), unit: i.unit }))}
            locs={locs ?? []} prices={prices} canEdit={can(me, "prices.edit")} channel={ch} />
          {pages > 1 && (
            <div className="row" style={{ gap: 6, marginTop: 10 }}>
              {page > 1 && <Link className="btn" href={href({ p: String(page - 1) })}>→ السابق</Link>}
              <span className="muted">صفحة {page} من {pages}</span>
              {page < pages && <Link className="btn" href={href({ p: String(page + 1) })}>التالي ←</Link>}
            </div>
          )}
        </>
      )}
    </>
  );
}
