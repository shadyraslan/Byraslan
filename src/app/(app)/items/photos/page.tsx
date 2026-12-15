import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, need, canSee } from "@/lib/perms";

async function review(fd: FormData) {
  "use server";
  await need("items.edit");
  const sb = await supabaseServer();
  const ids = String(fd.get("ids") || "").split(",").filter(Boolean).map(Number);
  if (ids.length) await sb.rpc("photo_review", { p_items: ids, p_accept: fd.get("accept") === "1" });
  revalidatePath("/items/photos");
}

/** مراجعة صور الأصناف اللي جت أوتوماتيك بالباركود (Open Food Facts): «تمام» = تفضل، «غلط» = تتشال والصنف ميتسألش عليه تاني */
export default async function PhotoReview() {
  const me = await getMe();
  if (!canSee(me, "items.edit")) redirect("/items");
  const sb = await supabaseServer();
  const [{ data: I, count }, { data: S }, { count: noPhoto }] = await Promise.all([
    sb.from("items").select("id,name,photo,code", { count: "exact" }).eq("photo_pending", true).order("id").limit(120),
    sb.from("settings").select("value").eq("key", "jobs.photo_fetch").maybeSingle(),
    sb.from("items").select("id", { count: "exact", head: true }).is("photo", null).eq("active", true).is("deleted_at", null),
  ]);
  const st = (S?.value ?? {}) as { found?: number; none?: number; failed?: number; done?: boolean; at?: string };
  const ids = (I ?? []).map((i) => i.id).join(",");
  return (
    <>
      <div className="top"><h1>مراجعة صور الأصناف</h1><a className="btn ghost" href="/items/google">🔍 صور من جوجل للأصناف التي بدون صورة</a></div>
      <div className="card muted" style={{ fontSize: 13.5 }}>
        هذه الصور جُلبت تلقائياً بالباركود. وجدنا <b className="num">{st.found ?? 0}</b> صورة · ملهمش صورة <b className="num">{st.none ?? 0}</b> · {st.done ? "انتهى" : "ما زال يعمل"}.
        المتبقي بدون صورة: <b className="num">{noPhoto ?? 0}</b> صنف. محتاجة مراجعة: <b className="num">{count ?? 0}</b>.
        الصورة تظهر في التطبيق من الآن؛ «خطأ» يزيلها.
      </div>
      {!!I?.length && (
        <form action={review} className="row" style={{ margin: "8px 0" }}>
          <input type="hidden" name="ids" value={ids} /><input type="hidden" name="accept" value="1" />
          <button className="btn">✓ كل ما في الصفحة سليم ({I.length})</button>
        </form>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 10 }}>
        {(I ?? []).map((i) => (
          <div key={i.id} className="card" style={{ padding: 8, margin: 0 }}>
            <img src={i.photo as string} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "contain", background: "#fff", borderRadius: 8 }} />
            <div style={{ fontSize: 13, fontWeight: 700, minHeight: 36 }}>{i.name}</div>
            <div className="row" style={{ gap: 6 }}>
              <form action={review}><input type="hidden" name="ids" value={i.id} /><input type="hidden" name="accept" value="1" /><button className="btn sm">تمام</button></form>
              <form action={review}><input type="hidden" name="ids" value={i.id} /><input type="hidden" name="accept" value="0" /><button className="btn sm ghost">غلط</button></form>
            </div>
          </div>
        ))}
      </div>
      {!I?.length && <div className="card muted">لا توجد صور في انتظار المراجعة.</div>}
    </>
  );
}
