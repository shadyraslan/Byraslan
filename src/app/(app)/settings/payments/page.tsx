import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { need } from "@/lib/perms";

/* حسابات الدفع في الكاشير: كذا إنستاباي وكذا محفظة، كل واحد باسمه (بيظهر للكاشير في نافذة الدفع) */
type Acc = { id: number; kind: string; name: string; number: string | null; locations: string[] | null; active: boolean; sort: number };

async function save(fd: FormData) {
  "use server";
  await need("settings.edit");
  const sb = await supabaseServer();
  const id = Number(fd.get("id") || 0);
  const row = {
    kind: String(fd.get("kind")) === "wallet" ? "wallet" : "instapay",
    name: String(fd.get("name") || "").trim(),
    number: String(fd.get("number") || "").trim() || null,
    locations: fd.getAll("loc").map(String).filter(Boolean),
    active: fd.get("active") === "on",
    sort: Number(fd.get("sort") || 0),
  };
  if (row.name.length < 2) return;
  if (!row.locations.length) (row as { locations: string[] | null }).locations = null;
  if (id) await sb.from("pay_accounts").update(row).eq("id", id);
  else await sb.from("pay_accounts").insert(row);
  revalidatePath("/settings/payments");
}

export default async function Payments() {
  await need("settings.edit");
  const sb = await supabaseServer();
  const [{ data: accs }, { data: locs }] = await Promise.all([
    sb.from("pay_accounts").select("*").order("sort").order("id"),
    sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop"]).order("sort"),
  ]);
  const L = (locs ?? []) as { id: string; name: string }[];
  const form = (a?: Acc) => (
    <form action={save} className="card" style={{ display: "grid", gap: 10, margin: 0 }}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid2">
        <label className="fld">النوع<select name="kind" defaultValue={a?.kind ?? "wallet"}><option value="wallet">محفظة</option><option value="instapay">إنستاباي</option></select></label>
        <label className="fld">الاسم الذي يظهر للكاشير<input name="name" defaultValue={a?.name ?? ""} placeholder="مثلًا: فودافون كاش رشدي" required /></label>
        <label className="fld">الرقم / العنوان (اختياري)<input name="number" defaultValue={a?.number ?? ""} dir="ltr" placeholder="01xxxxxxxxx أو name@instapay" /></label>
        <label className="fld">الترتيب<input name="sort" type="number" defaultValue={a?.sort ?? 0} /></label>
      </div>
      <div>
        <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>الفروع (إذا لم تختر شيئاً = كل الفروع)</div>
        <div className="row" style={{ gap: 12 }}>{L.map((l) => <label key={l.id} className="row" style={{ gap: 4 }}><input type="checkbox" name="loc" value={l.id} defaultChecked={!!a?.locations?.includes(l.id)} /> {l.name}</label>)}</div>
      </div>
      <label className="row" style={{ gap: 6 }}><input type="checkbox" name="active" defaultChecked={a ? a.active : true} /> شغّال</label>
      <button className="btn pri" style={{ justifySelf: "start" }}>{a ? "احفظ" : "ضيف الحساب"}</button>
    </form>
  );
  return (
    <div style={{ display: "grid", gap: 14, maxWidth: 820 }}>
      <h1 style={{ margin: 0 }}>حسابات الدفع في الكاشير</h1>
      <div className="muted">كل حساب إنستاباي أو محفظة هنا يظهر للكاشير في نافذة الدفع باسمه، ويجب أن يُكتب معه رقم العملية. وتقرير الوردية يوضّح كم تم تحصيله على كل حساب.</div>
      {((accs ?? []) as Acc[]).map((a) => (
        <details key={a.id} className="card" style={{ margin: 0 }}>
          <summary style={{ cursor: "pointer", fontWeight: 800 }}>{a.kind === "wallet" ? "محفظة" : "إنستاباي"} — {a.name}{a.number ? ` (${a.number})` : ""}{a.active ? "" : " · واقف"}{a.locations?.length ? ` · ${a.locations.map((x) => L.find((l) => l.id === x)?.name ?? x).join("، ")}` : " · كل الفروع"}</summary>
          <div style={{ marginTop: 10 }}>{form(a)}</div>
        </details>
      ))}
      <h2 style={{ margin: "8px 0 0" }}>حساب جديد</h2>
      {form()}
    </div>
  );
}
