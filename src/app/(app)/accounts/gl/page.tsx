import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, can, canSee } from "@/lib/perms";
import ManualEntry from "./ManualEntry";
import { closeMonth, rebuild, reverseEntry } from "./actions";

type Row = { code: string; name: string; parent: string | null; type: string; postable: boolean; sort: number; open_dr: number; open_cr: number; dr: number; cr: number; close_dr: number; close_cr: number };
const TABS: [string, string][] = [["tb", "ميزان المراجعة"], ["is", "قائمة الدخل"], ["bs", "الميزانية"], ["gl", "كشف حساب"], ["je", "القيود"], ["inv", "تقييم المخزون"], ["new", "قيد يدوي"], ["close", "إقفال الشهور"]];
const SRC: Record<string, string> = { sale: "فاتورة كاشير", sale_return: "مرتجع كاشير", order: "طلب أونلاين", order_pay: "تحصيل طلب", order_card: "دفع كارت", rider_cash: "كاش كابتن", rider_settle: "تسليم كابتن",
  order_return: "مرتجع أونلاين", compensation: "تعويض", stock: "مخزون", receipt: "استلام مورد", supplier_pay: "دفع مورد", expense: "مصروف", custody: "عهدة", payroll: "مسير مرتبات",
  salary_paid: "قبض مرتب", credit_pay: "تحصيل آجل", partner: "شريك ماركت", transfer: "تحويل خزن", manual: "قيد يدوي" };
const f = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const N = ({ v }: { v: number }) => <span className="num" style={{ color: v < 0 ? "var(--bad)" : undefined }}>{v ? f(v) : "—"}</span>;

/** الدفتر العام: القيود بتتعمل لوحدها من كل عملية (كل ١٠ دقايق)، والمحاسب بيضيف القيود اليدوية ويقفل الشهر */
export default async function GL({ searchParams }: { searchParams: Promise<{ t?: string; from?: string; to?: string; loc?: string; acc?: string; src?: string }> }) {
  const me = await getMe();
  if (!canSee(me, "acc.view")) redirect("/dashboard");
  const sp = await searchParams;
  const t = sp.t || "tb";
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
  const from = sp.from || `${today.slice(0, 7)}-01`, to = sp.to || today;
  const sb = await supabaseServer();
  const [{ data: T, error }, { data: locs }, { data: P }] = await Promise.all([
    sb.rpc("gl_trial", { p_from: t === "bs" ? "1900-01-01" : from, p_to: to, p_loc: sp.loc || null }),
    sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "factory", "warehouse"]).order("sort"),
    sb.from("gl_periods").select("month,closed_at").order("month", { ascending: false }),
  ]);
  const rows = (T ?? []) as Row[];
  const kids = (c: string) => rows.filter((r) => r.parent === c);
  // مجموع الحساب الرئيسي = مجموع اللي تحته
  const tot = (r: Row): Omit<Row, "code" | "name" | "parent" | "type" | "postable" | "sort"> => {
    const k = kids(r.code);
    if (!k.length) return r;
    return k.map(tot).reduce((a, b) => ({ open_dr: a.open_dr + b.open_dr, open_cr: a.open_cr + b.open_cr, dr: a.dr + b.dr, cr: a.cr + b.cr, close_dr: a.close_dr + b.close_dr, close_cr: a.close_cr + b.close_cr }),
      { open_dr: +r.open_dr, open_cr: +r.open_cr, dr: +r.dr, cr: +r.cr, close_dr: +r.close_dr, close_cr: +r.close_cr });
  };
  const net = (r: Row, side: "close" | "move") => { const x = tot(r); const d = side === "close" ? x.close_dr - x.close_cr : x.dr - x.cr; return "ax".includes(r.type) ? d : -d; };
  const used = (r: Row) => { const x = tot(r); return !!(x.open_dr || x.open_cr || x.dr || x.cr); };
  const depth = (r: Row): number => (r.parent ? 1 + depth(rows.find((p) => p.code === r.parent)!) : 0);
  const tree = (root: Row[]): Row[] => root.flatMap((r) => (used(r) ? [r, ...tree(kids(r.code))] : []));
  const top = rows.filter((r) => !r.parent);
  const q = (o: Record<string, string | undefined>) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries({ t, from: sp.from, to: sp.to, loc: sp.loc, ...o })) if (v) u.set(k, v); return `/accounts/gl?${u}`; };
  const postable = rows.filter((r) => r.postable).map((r) => ({ code: r.code, name: r.name }));

  let body: React.ReactNode = null;
  if (t === "tb") {
    const all = rows.filter((r) => r.postable);
    const S = (k: keyof Row) => all.reduce((a, r) => a + Number(r[k]), 0);
    body = (
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>الحساب</th><th>أول المدة مدين</th><th>أول المدة دائن</th><th>حركة مدين</th><th>حركة دائن</th><th>آخر المدة مدين</th><th>آخر المدة دائن</th></tr></thead>
          <tbody>
            {tree(top).map((r) => { const x = tot(r); const b = !r.postable; return (
              <tr key={r.code} style={b ? { background: "var(--sunk)" } : undefined}>
                <td style={{ paddingInlineStart: 8 + depth(r) * 16 }}>{b ? <b>{r.code} {r.name}</b> : <Link href={q({ t: "gl", acc: r.code })}>{r.code} {r.name}</Link>}</td>
                {(["open_dr", "open_cr", "dr", "cr", "close_dr", "close_cr"] as const).map((k) => <td key={k}>{b ? <b><N v={x[k]} /></b> : <N v={x[k]} />}</td>)}
              </tr>); })}
            <tr style={{ background: "var(--sunk)" }}><td><b>الإجمالي</b></td>{(["open_dr", "open_cr", "dr", "cr", "close_dr", "close_cr"] as const).map((k) => <td key={k}><b><N v={S(k)} /></b></td>)}</tr>
          </tbody>
        </table>
        <div className={Math.abs(S("close_dr") - S("close_cr")) < 0.01 ? "okmsg" : "badmsg"} style={{ marginTop: 8 }}>
          {Math.abs(S("close_dr") - S("close_cr")) < 0.01 ? "✓ الميزان متوازن: إجمالي المدين = إجمالي الدائن" : `الميزان غير متوازن — الفرق ${f(S("close_dr") - S("close_cr"))}`}
        </div>
      </div>
    );
  }
  if (t === "is") {
    const sec = (code: string) => rows.find((r) => r.code === code)!;
    const R = net(sec("4"), "move"), X = net(sec("5"), "move"), cogs = net(sec("51"), "move");
    const lines = (root: Row) => tree(kids(root.code)).map((r) => (
      <tr key={r.code}><td style={{ paddingInlineStart: 8 + (depth(r) - 1) * 16 }}>{r.postable ? <Link href={q({ t: "gl", acc: r.code })}>{r.name}</Link> : <b>{r.name}</b>}</td><td><N v={net(r, "move")} /></td></tr>));
    body = (
      <div className="card" style={{ overflowX: "auto", maxWidth: 720 }}>
        <table><tbody>
          <tr style={{ background: "var(--sunk)" }}><td><b>الإيرادات</b></td><td><b><N v={R} /></b></td></tr>{lines(sec("4"))}
          <tr style={{ background: "var(--sunk)" }}><td><b>مجمل الربح (الإيرادات − تكلفة المبيعات والفاقد)</b></td><td><b><N v={R - cogs} /></b></td></tr>
          <tr style={{ background: "var(--sunk)" }}><td><b>المصروفات</b></td><td><b><N v={X} /></b></td></tr>{lines(sec("5"))}
          <tr style={{ background: "var(--sunk)" }}><td><b>صافي الربح</b></td><td><b><N v={R - X} /></b></td></tr>
        </tbody></table>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>من {from} لحد {to}. الإيرادات بعد المرتجعات والخصومات (سطورها بالسالب).</div>
      </div>
    );
  }
  if (t === "bs") {
    const sec = (code: string) => rows.find((r) => r.code === code)!;
    const A = net(sec("1"), "close"), L = net(sec("2"), "close"), E = net(sec("3"), "close"), P = net(sec("4"), "close") - net(sec("5"), "close");
    const lines = (root: Row) => tree(kids(root.code)).map((r) => (
      <tr key={r.code}><td style={{ paddingInlineStart: 8 + (depth(r) - 1) * 16 }}>{r.postable ? <Link href={q({ t: "gl", acc: r.code, from: undefined })}>{r.name}</Link> : <b>{r.name}</b>}</td><td><N v={net(r, "close")} /></td></tr>));
    body = (
      <div className="card" style={{ overflowX: "auto", maxWidth: 720 }}>
        <table><tbody>
          <tr style={{ background: "var(--sunk)" }}><td><b>الأصول (ما نملكه)</b></td><td><b><N v={A} /></b></td></tr>{lines(sec("1"))}
          <tr style={{ background: "var(--sunk)" }}><td><b>الخصوم (ما علينا)</b></td><td><b><N v={L} /></b></td></tr>{lines(sec("2"))}
          <tr style={{ background: "var(--sunk)" }}><td><b>حقوق الملكية</b></td><td><b><N v={E + P} /></b></td></tr>{lines(sec("3"))}
          <tr><td style={{ paddingInlineStart: 24 }}>أرباح الفترة (لم تُقفل بعد)</td><td><N v={P} /></td></tr>
          <tr style={{ background: "var(--sunk)" }}><td><b>الخصوم + حقوق الملكية</b></td><td><b><N v={L + E + P} /></b></td></tr>
        </tbody></table>
        <div className={Math.abs(A - (L + E + P)) < 0.01 ? "okmsg" : "badmsg"} style={{ marginTop: 8 }}>{Math.abs(A - (L + E + P)) < 0.01 ? `✓ الميزانية متوازنة في ${to}` : `فرق ${f(A - (L + E + P))}`}</div>
      </div>
    );
  }
  if (t === "gl") {
    const acc = sp.acc || "110";
    const { data: G } = await sb.rpc("gl_ledger", { p_account: acc, p_from: from, p_to: to, p_loc: sp.loc || null });
    const g = (G ?? { open: 0, rows: [] }) as { open: number; rows: { id: number; day: string; memo: string; src: string; acc: string; party: string | null; dr: number; cr: number; bal: number }[] };
    const name = (c: string) => rows.find((r) => r.code === c)?.name ?? c;
    body = (
      <>
        <form className="card row" style={{ alignItems: "end", gap: 8, flexWrap: "wrap" }}>
          <input type="hidden" name="t" value="gl" /><input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} />{sp.loc && <input type="hidden" name="loc" value={sp.loc} />}
          <label className="fld" style={{ minWidth: 260 }}>الحساب<select name="acc" defaultValue={acc}>{rows.map((r) => <option key={r.code} value={r.code}>{"  ".repeat(depth(r))}{r.code} — {r.name}</option>)}</select></label>
          <button className="btn pri">اعرض</button>
        </form>
        <div className="card" style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>التاريخ</th><th>قيد</th><th>البيان</th><th>الحساب</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
            <tbody>
              <tr style={{ background: "var(--sunk)" }}><td colSpan={6}><b>رصيد أول المدة</b></td><td><b><N v={g.open} /></b></td></tr>
              {g.rows.map((r, i) => (
                <tr key={i}><td className="num">{r.day}</td><td><Link href={q({ t: "je", src: String(r.id) })}>#{r.id}</Link></td><td>{r.memo ?? SRC[r.src] ?? r.src}{r.party ? ` · ${r.party}` : ""}</td>
                  <td className="muted" style={{ fontSize: 12 }}>{r.acc === acc ? "" : name(r.acc)}</td><td><N v={r.dr} /></td><td><N v={r.cr} /></td><td><N v={r.bal} /></td></tr>
              ))}
              {!g.rows.length && <tr><td colSpan={7} className="muted">لا توجد حركة في هذه الفترة</td></tr>}
            </tbody>
          </table>
        </div>
      </>
    );
  }
  if (t === "je") {
    let qy = sb.from("gl_entries").select("id,day,source,source_id,memo,manual,reverses,gl_lines(account,debit,credit,party)").gte("day", from).lte("day", to).order("day", { ascending: false }).order("id", { ascending: false }).limit(150);
    if (sp.src && /^\d+$/.test(sp.src)) qy = sb.from("gl_entries").select("id,day,source,source_id,memo,manual,reverses,gl_lines(account,debit,credit,party)").eq("id", Number(sp.src));
    else if (sp.src) qy = qy.eq("source", sp.src);
    if (sp.loc) qy = qy.eq("location_id", sp.loc);
    const { data: E } = await qy;
    const name = (c: string) => rows.find((r) => r.code === c)?.name ?? c;
    body = (
      <>
        <div className="row" style={{ gap: 6, flexWrap: "wrap", margin: "6px 0" }}>
          <Link className={`btn sm ${!sp.src ? "" : "ghost"}`} href={q({ src: undefined })}>الكل</Link>
          {Object.entries(SRC).map(([k, v]) => <Link key={k} className={`btn sm ${sp.src === k ? "" : "ghost"}`} href={q({ src: k })}>{v}</Link>)}
        </div>
        {(E ?? []).map((e) => (
          <div key={e.id} className="card" style={{ padding: 10 }}>
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <b>#{e.id}</b><span className="num muted">{e.day}</span><span className="pill">{SRC[e.source] ?? e.source}</span><span style={{ flex: 1 }}>{e.memo}</span>
              {e.manual && can(me, "acc.close") && !e.reverses && <form action={reverseEntry}><input type="hidden" name="id" value={e.id} /><button className="btn sm ghost">اعكس القيد</button></form>}
            </div>
            <table style={{ marginTop: 6 }}><tbody>
              {(e.gl_lines as { account: string; debit: number; credit: number; party: string | null }[]).sort((a, b) => Number(b.debit) - Number(a.debit)).map((l, i) => (
                <tr key={i}><td style={{ paddingInlineStart: Number(l.credit) ? 28 : 8 }}>{Number(l.credit) ? "إلى ح/ " : "من ح/ "}{l.account} {name(l.account)}{l.party ? ` · ${l.party}` : ""}</td><td><N v={Number(l.debit)} /></td><td><N v={Number(l.credit)} /></td></tr>
              ))}
            </tbody></table>
          </div>
        ))}
        {!E?.length && <div className="card muted">لا توجد قيود</div>}
      </>
    );
  }
  if (t === "inv") {
    const { data: V } = await sb.rpc("stock_valuation", { p_loc: sp.loc || null });
    const v = (V ?? []) as { item_id: number; name: string; arm: string; kind: string; location_id: string; qty: number; unit_cost: number; value: number }[];
    const lname = new Map((locs ?? []).map((l) => [l.id, l.name]));
    const byLoc = new Map<string, number>(); v.forEach((r) => byLoc.set(r.location_id, (byLoc.get(r.location_id) ?? 0) + Number(r.value)));
    const total = v.reduce((a, r) => a + Number(r.value), 0);
    const book = ["1241", "1243"].reduce((a, c) => { const r = rows.find((x) => x.code === c); return a + (r ? Number(r.close_dr) - Number(r.close_cr) : 0); }, 0);
    body = (
      <>
        <div className="grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
          <div className="card"><div className="muted">قيمة المخزون الفعلي (الرصيد × متوسط التكلفة)</div><b className="num" style={{ fontSize: 20 }}>{f(total)}</b></div>
          <div className="card"><div className="muted">رصيد المخزون في الدفتر</div><b className="num" style={{ fontSize: 20 }}>{f(book)}</b></div>
          <div className="card"><div className="muted">الفرق (محتاج تسوية جرد أو رصيد افتتاحي)</div><b className="num" style={{ fontSize: 20, color: Math.abs(total - book) > 1 ? "var(--bad)" : undefined }}>{f(total - book)}</b></div>
        </div>
        <div className="card" style={{ overflowX: "auto" }}>
          <table><thead><tr><th>المكان</th><th>القيمة</th></tr></thead>
            <tbody>{[...byLoc].sort((a, b) => b[1] - a[1]).map(([l, x]) => <tr key={l}><td>{lname.get(l) ?? l}</td><td><N v={x} /></td></tr>)}</tbody></table>
        </div>
        <div className="card" style={{ overflowX: "auto" }}>
          <table><thead><tr><th>الصنف</th><th>المكان</th><th>الرصيد</th><th>متوسط التكلفة</th><th>القيمة</th></tr></thead>
            <tbody>{v.sort((a, b) => Number(b.value) - Number(a.value)).slice(0, 300).map((r, i) => (
              <tr key={i}><td>{r.name}</td><td>{lname.get(r.location_id) ?? r.location_id}</td><td className="num">{f(Number(r.qty))}</td><td><N v={Number(r.unit_cost)} /></td><td><N v={Number(r.value)} /></td></tr>))}</tbody></table>
          {v.length > 300 && <div className="muted" style={{ fontSize: 12.5 }}>أول ٣٠٠ صنف بالقيمة من {v.length}</div>}
        </div>
      </>
    );
  }
  if (t === "new") body = can(me, "acc.close") || can(me, "acc.post")
    ? <><div className="card muted" style={{ fontSize: 13.5, lineHeight: 1.8 }}>القيود اليدوية للعمليات غير المسجّلة في السيستم: <b>الرصيد الافتتاحي</b> (فلوس الخزن والبنك يوم البداية قصاد رأس المال)، <b>الأصول الثابتة والإهلاك</b>، والتسويات. باقي الحركات كلها تُسجَّل تلقائياً.</div><ManualEntry accounts={postable} locs={locs ?? []} /></>
    : <div className="card muted">محتاج صلاحية تسجيل القيود</div>;
  if (t === "close") {
    const closed = new Set((P ?? []).map((p) => String(p.month).slice(0, 7)));
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(`${today.slice(0, 7)}-15T12:00:00`); d.setMonth(d.getMonth() - i); return d.toISOString().slice(0, 7); });
    body = (
      <>
        <div className="card muted" style={{ fontSize: 13.5, lineHeight: 1.8 }}>الشهر المقفول تتجمد قيوده: لا يمكن إضافة قيد فيه ولا تغييره بعملية قديمة. إذا احتجت تعديل شيء افتح الشهر أولاً (بصلاحية «إقفال الشهر»).</div>
        <div className="card" style={{ overflowX: "auto", maxWidth: 560 }}>
          <table><tbody>
            {months.map((m) => (
              <tr key={m}><td className="num">{m}</td><td>{closed.has(m) ? "🔒 مقفول" : "مفتوح"}</td>
                <td>{can(me, "acc.close") && <form action={closeMonth}><input type="hidden" name="m" value={m} /><input type="hidden" name="close" value={closed.has(m) ? "0" : "1"} /><button className={`btn sm ${closed.has(m) ? "ghost" : ""}`}>{closed.has(m) ? "افتح الشهر" : "اقفل الشهر"}</button></form>}</td></tr>
            ))}
          </tbody></table>
        </div>
        <form action={rebuild} className="card row" style={{ alignItems: "end", gap: 8 }}>
          <label className="fld">إعادة بناء القيود من<input type="date" name="from" /></label><label className="fld">لحد<input type="date" name="to" /></label>
          <button className="btn ghost">أعد البناء (الشهور المفتوحة فقط)</button>
        </form>
      </>
    );
  }

  return (
    <>
      <div className="top"><h1>الدفتر العام</h1></div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap", margin: "0 0 8px" }}>
        {TABS.map(([k, v]) => <Link key={k} className={`btn sm ${t === k ? "" : "ghost"}`} href={q({ t: k, src: undefined, acc: k === "gl" ? sp.acc : undefined })}>{v}</Link>)}
      </div>
      {!["new", "close"].includes(t) && (
        <form className="card row" style={{ alignItems: "end", gap: 8, flexWrap: "wrap" }}>
          <input type="hidden" name="t" value={t} />{sp.acc && <input type="hidden" name="acc" value={sp.acc} />}
          {t !== "bs" && <label className="fld">من<input type="date" name="from" defaultValue={from} /></label>}
          <label className="fld">{t === "bs" ? "في يوم" : "لحد"}<input type="date" name="to" defaultValue={to} /></label>
          <label className="fld">الفرع<select name="loc" defaultValue={sp.loc ?? ""}><option value="">كل الشركة</option>{(locs ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <button className="btn pri">اعرض</button>
        </form>
      )}
      {error && <div className="badmsg">{error.message}</div>}
      {body}
    </>
  );
}
