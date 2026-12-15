import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, canSee, can, need } from "@/lib/perms";

type St = { id: string; name: string; type: string; store_kind: string | null; temp: string | null; active: boolean; items: number; qty: number; value: number; last_move: string | null };

const KINDS: [string, string, string][] = [
  ["raw_meat", "خامات فراخ ولحوم فريش", "🥩"], ["veg", "خضار", "🥬"], ["spice", "توابل", "🧂"], ["consumables", "مستهلكات", "📦"],
  ["wip", "إنتاج تحت التشغيل", "⚙️"], ["finished", "تام الصنع (جاهز للبيع)", "✅"], ["waste", "هالك وتبرعات", "🗑"],
  ["cold", "ثلاجة / فريزر", "❄️"], ["receiving", "استلام مشتريات", "🚚"], ["other", "أخرى", "🏷"],
];
const TEMP: Record<string, [string, string]> = { normal: ["عادي", "var(--muted)"], chill: ["تبريد", "#0891b2"], freeze: ["تجميد", "#2563eb"] };
const kindOf = (k: string | null) => KINDS.find(([x]) => x === k) ?? KINDS[KINDS.length - 1];
const n = (x: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(x);
const msg = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");

async function createStore(fd: FormData) {
  "use server";
  await need("stock.edit", "settings.edit");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("store_create", { p_name: String(fd.get("name") ?? ""), p_kind: String(fd.get("kind") ?? ""), p_temp: String(fd.get("temp") ?? "") });
  revalidatePath("/stock/stores");
  redirect(error ? `/stock/stores?err=${encodeURIComponent(msg(error))}` : `/stock/stores?ok=${encodeURIComponent("تم فتح المخزن")}`);
}
async function updateStore(fd: FormData) {
  "use server";
  await need("stock.edit", "settings.edit");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("store_update", {
    p_id: String(fd.get("id")), p_name: String(fd.get("name") ?? ""), p_kind: String(fd.get("kind") ?? ""), p_temp: String(fd.get("temp") ?? ""),
    p_active: String(fd.get("active")) === "1",
  });
  revalidatePath("/stock/stores");
  redirect(error ? `/stock/stores?err=${encodeURIComponent(msg(error))}` : `/stock/stores?ok=${encodeURIComponent("تم الحفظ")}`);
}

/** مخازن المصنع: كل مخزن بنوعه ودرجة حرارته ورصيده — وفتح مخزن جديد */
export default async function Stores({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; edit?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (!["stock.view", "stock.edit"].some((p) => canSee(me, p))) redirect("/dashboard");
  const edit = !!me && (me.isOwner || can(me, "stock.edit") || can(me, "settings.edit"));
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("factory_stores");
  const S = (data ?? []) as St[];
  const on = S.filter((s) => s.active);
  const off = S.filter((s) => !s.active);
  const total = on.reduce((a, s) => a + Number(s.value), 0);
  const card = (s: St) => {
    const [, kl, ic] = kindOf(s.store_kind);
    const t = TEMP[s.temp ?? "normal"] ?? TEMP.normal;
    const editing = sp.edit === s.id;
    return (
      <div key={s.id} className="card" style={{ margin: 0, display: "grid", gap: 8, borderTop: `4px solid ${t[1]}`, opacity: s.active ? 1 : 0.6 }}>
        <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap", gap: 8 }}>
          <span style={{ fontSize: 26 }}>{ic}</span>
          <div style={{ flex: 1 }}><b style={{ fontSize: 15.5 }}>{s.name}</b><div className="muted" style={{ fontSize: 12.5 }}>{kl}</div></div>
          <span className="pill" style={{ color: t[1], whiteSpace: "nowrap" }}>{s.temp === "freeze" ? "❄️ " : s.temp === "chill" ? "🧊 " : ""}{t[0]}</span>
        </div>
        <div className="row" style={{ gap: 14 }}>
          <span><b className="num">{s.items}</b> <span className="muted">صنف</span></span>
          <span><b className="num">{n(Number(s.qty))}</b> <span className="muted">كمية</span></span>
          {Number(s.value) > 0 && <span><b className="num">{n(Number(s.value))}</b> <span className="muted">ج بالتكلفة</span></span>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Link className="btn" href={`/stock?loc=${s.id}`}>📋 الأصناف</Link>
          <Link className="btn" href={`/stock/count`}>🧮 جرد</Link>
          {edit && <Link className="btn" href={editing ? "/stock/stores" : `/stock/stores?edit=${s.id}`}>✏️</Link>}
        </div>
        {editing && edit && (
          <form action={updateStore} style={{ display: "grid", gap: 6 }}>
            <input type="hidden" name="id" value={s.id} />
            <label className="fld">الاسم<input name="name" defaultValue={s.name} required /></label>
            <div className="row" style={{ gap: 6 }}>
              <label className="fld" style={{ flex: 1 }}>النوع<select name="kind" defaultValue={s.store_kind ?? "other"}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="fld">الحرارة<select name="temp" defaultValue={s.temp ?? "normal"}>{Object.entries(TEMP).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </div>
            <label className="fld">الحالة<select name="active" defaultValue={s.active ? "1" : "0"}><option value="1">شغال</option><option value="0">موقوف</option></select></label>
            <button className="btn pri">حفظ</button>
          </form>
        )}
        <div className="muted" style={{ fontSize: 12 }}>{s.last_move ? `آخر حركة ${new Date(s.last_move).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : "لا توجد حركة بعد"}</div>
      </div>
    );
  };
  const groups: [string, string[]][] = [
    ["الخامات والمستهلكات", ["raw_meat", "veg", "spice", "consumables", "receiving"]],
    ["الإنتاج", ["wip", "finished", "waste"]],
    ["الثلاجات والفريزرات", ["cold"]],
    ["مخازن أخرى", ["other"]],
  ];
  return (
    <>
      <div className="top"><h1>مخازن المصنع</h1></div>
      {error && <div className="badmsg">{error.message}</div>}
      {sp.err && <div className="badmsg">{sp.err}</div>}
      {sp.ok && <div className="okmsg">{sp.ok}</div>}
      <div className="kpis">
        <div className="kpi"><span>مخازن شغالة</span><b className="num">{on.length}</b></div>
        <div className="kpi"><span>قيمة البضاعة فيهم (بالتكلفة)</span><b className="num">{n(total)} ج</b></div>
      </div>
      {groups.map(([title, ks]) => {
        const L = on.filter((s) => ks.includes(s.store_kind ?? "other"));
        if (!L.length) return null;
        return (
          <div key={title} style={{ marginBottom: 16 }}>
            <h2 style={{ margin: "6px 4px 8px" }}>{title}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>{L.map(card)}</div>
          </div>
        );
      })}
      {off.length > 0 && (
        <details className="card"><summary>مخازن موقوفة ({off.length})</summary>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10, marginTop: 10 }}>{off.map(card)}</div>
        </details>
      )}
      {edit && (
        <form action={createStore} className="card" style={{ display: "grid", gap: 8, maxWidth: 620 }}>
          <h2 style={{ margin: 0 }}>＋ افتح مخزن جديد</h2>
          <label className="fld">اسم المخزن<input name="name" required placeholder="مثلاً: فريزر ٣، مخزن الأرز والبقوليات" /></label>
          <div className="row" style={{ gap: 8 }}>
            <label className="fld" style={{ flex: 1 }}>النوع<select name="kind" defaultValue="other">{KINDS.map(([k, l, ic]) => <option key={k} value={k}>{ic} {l}</option>)}</select></label>
            <label className="fld">درجة الحرارة<select name="temp" defaultValue="normal">{Object.entries(TEMP).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          </div>
          <button className="btn pri" style={{ justifySelf: "start" }}>افتح المخزن</button>
        </form>
      )}
    </>
  );
}
