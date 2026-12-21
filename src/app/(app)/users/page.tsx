import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can } from "@/lib/perms";
import { grantMany, revoke, revokeGroup, removeStaff, restoreStaff, pauseGrants } from "./actions";
import PermPicker from "./PermPicker";
import { resetStaffPassword, setStaffActive, updateStaff, viewAs } from "./staff";
import NewStaff, { WorkPlace } from "./NewStaff";

export default async function Users({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  const sb = await supabaseServer();
  const [{ data: users }, { data: perms }, { data: grants }, { data: locs }, { data: sups }, { data: gone }] = await Promise.all([
    sb.from("profiles").select("id,name,is_owner,phone,job,home_loc,active,login,work_place,supplier_id").is("deleted_at", null).eq("is_test", false).order("name"),
    sb.from("permissions").select("id,grp,label").order("grp"),
    sb.from("grants").select("user_id,perm,until,max_amount,granted_by,paused"),
    sb.from("locations").select("id,name").eq("active", true).neq("type", "section").order("sort"),
    sb.from("suppliers").select("id,name").order("name"),
    sb.from("profiles").select("id,name,job,login,deleted_at").not("deleted_at", "is", null).eq("is_test", false).order("deleted_at", { ascending: false }),
  ]);
  const sn = (id: number | null) => (sups ?? []).find((x) => x.id === id)?.name ?? "";
  const where = (u: { work_place?: string | null; home_loc: string | null; supplier_id?: number | null }) =>
    u.work_place === "outside" ? "خارج الفروع" : u.work_place === "supplier" ? `مورد: ${sn(u.supplier_id ?? null)}` : ln(u.home_loc);
  const ln = (id: string | null) => (locs ?? []).find((l) => l.id === id)?.name ?? "";
  const edit = can(me, "users.manage");
  // حذف الحسابات: المالك أي حد، واللي معاه users.delete أي حد مش معاه نفس الصلاحية (والقاعدة نفسها متأكدة في staff_can_remove)
  const canDel = can(me, "users.delete");
  const delOk = (id: string) => !!me && id !== me.id && (me.isOwner || (canDel && !(grants ?? []).some((g) => g.user_id === id && g.perm === "users.delete" && !g.paused)));
  const grps = [...new Set((perms ?? []).map((p) => p.grp))];
  return (
    <>
      <div className="top"><h1>المستخدمين والصلاحيات</h1></div>
      {sp.err && <div className="badmsg">{sp.err}</div>}{sp.ok && <div className="okmsg">{sp.ok}</div>}
      {edit && <NewStaff locs={locs ?? []} sups={sups ?? []} />}
      <div className="note" style={{ marginBottom: 14 }}>الموظف يدخل باسم المستخدم (أو الموبايل إذا كان مسجّلاً) والرقم السري. «جرّب كأنه هو» يُدخلك بحسابه لترى النظام بصلاحياته، وزر «ارجع لحسابي» بالأعلى يعيدك. أي صلاحية من صلاحيات المالك يمكنك منحها لأي شخص، لمدة أو بحد مبلغ.</div>
      {(users ?? []).map((u) => {
        const mine = (grants ?? []).filter((g) => g.user_id === u.id);
        return (
          <div key={u.id} id={`u-${u.id}`} className="card">
            <h2><a href={`/hr/employee/${u.id}`}>{u.name}</a> {u.is_owner && <span className="pill">المالك — كل الصلاحيات</span>}{u.active === false && <span className="pill" style={{ color: "var(--bad)" }}>موقوف</span>}</h2>
            <div className="muted" style={{ fontSize: 12.5 }}>{[u.job, where(u), u.login ? `اسم الدخول: ${u.login}` : "ليس له اسم دخول بعد"].filter(Boolean).join(" · ")}</div>
            {edit && !u.is_owner && (
              <details style={{ margin: "6px 0" }}>
                <summary className="muted" style={{ cursor: "pointer" }}>اسم الدخول ومكان الشغل</summary>
                <form action={updateStaff} className="row" style={{ marginTop: 6 }}>
                  <input type="hidden" name="id" value={u.id} />
                  <label className="fld">اسم المستخدم<input name="login" defaultValue={u.login && !/^[+\d\s-]+$/.test(u.login) ? u.login : u.name} required /></label>
                  <WorkPlace locs={locs ?? []} sups={sups ?? []} w0={u.work_place ?? "branch"} loc0={u.home_loc ?? ""} sup0={u.supplier_id ? String(u.supplier_id) : ""} />
                  <button className="btn pri">احفظ</button>
                </form>
              </details>
            )}
            {edit && !u.is_owner && (
              <div className="row" style={{ gap: 6 }}>
                {me?.isOwner && u.active !== false && <form action={viewAs}><input type="hidden" name="id" value={u.id} /><button className="btn" style={{ height: 34 }}>👁 جرّب كأنه هو</button></form>}
                <form action={resetStaffPassword} className="row" style={{ gap: 6 }}><input type="hidden" name="id" value={u.id} /><input name="password" placeholder="رقم سري جديد" inputMode="numeric" dir="ltr" style={{ width: 130, height: 34 }} /><button className="btn" style={{ height: 34 }}>غيّر</button></form>
                <form action={setStaffActive}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={u.active === false ? "1" : "0"} /><button className="btn" style={{ height: 34, color: u.active === false ? undefined : "#b45309" }} title="لن يتمكن الموظف من الدخول نهائياً حتى تعيده">{u.active === false ? "▶ رجّع الموظف" : "⛔ وقّف الموظف"}</button></form>
                {(grants ?? []).some((g) => g.user_id === u.id) && (() => {
                  const allPaused = (grants ?? []).filter((g) => g.user_id === u.id).every((g) => g.paused);
                  return <form action={pauseGrants}><input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="pause" value={allPaused ? "0" : "1"} /><button className="btn" style={{ height: 34 }} title="الصلاحيات تبقى مسجّلة لكنها غير مفعّلة — والموظف يمكنه الدخول">{allPaused ? "▶ رجّع كل صلاحياته" : "⏸ وقّف كل صلاحياته"}</button></form>;
                })()}
                {delOk(u.id) && <form action={removeStaff}><input type="hidden" name="id" value={u.id} /><button className="btn" style={{ height: 34, color: "var(--bad)" }} title="يُغلق الحساب ويختفي من هنا، وتبقى حركاته القديمة">🗑 احذف الحساب</button></form>}
              </div>
            )}
            {!edit && !u.is_owner && delOk(u.id) && (
              <div className="row" style={{ gap: 6 }}><form action={removeStaff}><input type="hidden" name="id" value={u.id} /><button className="btn" style={{ height: 34, color: "var(--bad)" }} title="يُغلق الحساب ويختفي من هنا، وتبقى حركاته القديمة">🗑 احذف الحساب</button></form></div>
            )}
            {!u.is_owner && (
              <>
                <div className="row" style={{ marginBottom: 8 }}>
                  {mine.map((g) => (
                    <form key={g.perm} action={revoke} style={{ display: "inline" }}>
                      <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="perm" value={g.perm} />
                      <span className="pill" style={g.paused ? { opacity: 0.55, textDecoration: "line-through" } : undefined} title={g.paused ? "موقوفة" : ""}>
                        {g.paused ? "⏸ " : ""}{(perms ?? []).find((p) => p.id === g.perm)?.label ?? g.perm}{g.until ? ` — حتى ${g.until}` : ""}
                        {edit && <button className="btn" formAction={pauseGrants} name="pause" value={g.paused ? "0" : "1"} title={g.paused ? "رجّعها" : "وقّفها من غير ما تتسحب"} style={{ height: 22, padding: "0 6px", textDecoration: "none" }}>{g.paused ? "▶" : "⏸"}</button>}
                        {edit && <button className="btn" style={{ height: 22, padding: "0 6px" }} title="اسحبها">×</button>}
                      </span>
                    </form>
                  ))}
                  {!mine.length && <span className="muted">ليس له صلاحيات</span>}
                </div>
                {edit && (
                  <details style={{ marginTop: 4 }}>
                    <summary className="btn" style={{ display: "inline-flex" }}>＋ اديله صلاحيات</summary>
                    <form action={grantMany} style={{ marginTop: 8 }}>
                      <input type="hidden" name="user_id" value={u.id} />
                      <PermPicker perms={perms ?? []} have={mine.map((g) => g.perm as string)} />
                    </form>
                  </details>
                )}
                {edit && mine.length > 0 && (
                  <form className="row" style={{ marginTop: 6 }}>
                    <input type="hidden" name="user_id" value={u.id} />
                    <label className="fld">اسحب مجموعة كاملة<select name="grp">{grps.filter((g) => mine.some((m) => (perms ?? []).find((p) => p.id === m.perm)?.grp === g)).map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
                    <button className="btn ghost" formAction={revokeGroup}>اسحب المجموعة</button>
                  </form>
                )}
              </>
            )}
          </div>
        );
      })}
      {(me?.isOwner || canDel) && (gone ?? []).length > 0 && (
        <details className="card">
          <summary><b>🗑 حسابات محذوفة ({(gone ?? []).length})</b> — رجّع أي حد بدل ما تعمله من الأول</summary>
          {(gone ?? []).map((g) => (
            <div key={g.id} className="row" style={{ padding: "6px 0", borderBottom: "1px dashed var(--line)", gap: 8 }}>
              <span style={{ flex: 1 }}><b>{g.name}</b> <span className="muted" style={{ fontSize: 12.5 }}>{[g.job, g.login && `اسم الدخول: ${g.login}`, `تم حذف ${String(g.deleted_at).slice(0, 10)}`].filter(Boolean).join(" · ")}</span></span>
              <form action={restoreStaff}><input type="hidden" name="id" value={g.id} /><button className="btn pri" style={{ height: 34 }}>↩️ رجّعه</button></form>
            </div>
          ))}
          <div className="note">يعود بنفس اسم الدخول والصلاحيات التي كانت معه، وحركاته القديمة كلها كما هي.</div>
        </details>
      )}
    </>
  );
}
