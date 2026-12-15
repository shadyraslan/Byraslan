import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, need, canSee } from "@/lib/perms";

async function decide(fd: FormData) {
  "use server";
  await need("items.edit");
  const sb = await supabaseServer();
  const ids = String(fd.get("ids") || fd.get("id") || "").split(",").filter(Boolean);
  const accept = fd.get("accept") === "1";
  for (const id of ids) await sb.rpc("merge_decide", { p_id: Number(id), p_accept: accept });
  revalidatePath("/items/merges");
}

/** مطابقة الأصناف: صنف رفعته الداتا إنتري وباركوده على صنف مؤقت (من ملف الأسعار) → «اقبل» = صنفها ياخد الباركود والسعر لو مالوش، والمؤقت يتشال */
export default async function Merges() {
  const me = await getMe();
  if (!canSee(me, "items.edit")) redirect("/items");
  const sb = await supabaseServer();
  const { data: M } = await sb.from("item_merges").select("id,prov_item,new_item,barcode,created_at").eq("status", "pending").order("id").limit(1000);
  const ids = [...new Set((M ?? []).flatMap((m) => [m.prov_item, m.new_item]))];
  const [{ data: I }, { data: P }, { count: prov }] = await Promise.all([
    ids.length ? sb.from("items").select("id,name,code,photo").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? sb.from("prices").select("item_id,price").in("item_id", ids).eq("channel", "app").eq("location_id", "roushdy") : Promise.resolve({ data: [] }),
    sb.from("items").select("id", { count: "exact", head: true }).eq("provisional", true).eq("active", true),
  ]);
  const IN = new Map((I ?? []).map((i) => [i.id as number, i as { id: number; name: string; code: string | null; photo: string | null }]));
  const PR = new Map((P ?? []).map((p) => [p.item_id as number, Number(p.price)]));
  const card = (id: number) => { const i = IN.get(id); return i ? <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>{i.photo ? <img src={i.photo} alt="" style={{ width: 40, height: 40, objectFit: "contain", background: "#fff", borderRadius: 8 }} /> : null}<div><b>{i.name}</b><div className="muted num" style={{ fontSize: 12 }}>{i.code ?? ""} · {PR.get(id) != null ? `${PR.get(id)} ج` : "من غير سعر"}</div></div></div> : <span className="muted">#{id}</span>; };
  return (
    <>
      <div className="top"><h1>مطابقة الأصناف</h1></div>
      <div className="card muted" style={{ fontSize: 13.5 }}>
        فيه <b className="num">{prov ?? 0}</b> صنف مؤقت من ملف الأسعار (ظاهرة في التطبيق). عندما يرفع مدخل البيانات صنفاً باركوده على صنف مؤقت، يظهر هنا:
        <b> «اقبل»</b> = صنفها ياخد الباركود (والسعر وأسعار المنافسين والقسم والصورة لو ناقصين عندها) والصنف المؤقت يتشال. <b>«ارفض»</b> = يبقى الاثنان، ويبقى الباركود على المؤقت.
        وإذا رفعت صنفاً بنفس كود الصنف المؤقت (الكود = الباركود) يُحدَّث فوراً ويصبح صنفه.
      </div>
      {!!M?.length && (
        <form action={decide} className="row" style={{ margin: "8px 0" }}>
          <input type="hidden" name="ids" value={(M ?? []).map((m) => m.id).join(",")} /><input type="hidden" name="accept" value="1" />
          <button className="btn pri">✓ اقبل الكل ({M.length})</button>
        </form>
      )}
      <div className="card" style={{ overflowX: "auto" }}>
        <table><thead><tr><th>صنف الداتا إنتري</th><th>الصنف المؤقت</th><th>الباركود</th><th></th></tr></thead>
          <tbody>{(M ?? []).map((m) => (
            <tr key={m.id}>
              <td>{card(m.new_item)}</td><td>{card(m.prov_item)}</td><td className="num">{m.barcode}</td>
              <td><div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                <form action={decide}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="accept" value="1" /><button className="btn pri" style={{ height: 32 }}>اقبل</button></form>
                <form action={decide}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="accept" value="0" /><button className="btn" style={{ height: 32 }}>ارفض</button></form>
              </div></td>
            </tr>))}
            {!M?.length && <tr><td colSpan={4} className="muted">لا توجد مطابقات في الانتظار</td></tr>}</tbody></table>
      </div>
    </>
  );
}
