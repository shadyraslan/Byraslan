"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Br = { id: string; name: string; ploc: string | null; pname: string | null };
type Fam = { id: number; name: string; parent: number | null };
type It = { id: number; code: string | null; name: string; unit: string | null; photo: string | null; fam: number | null; grp: number | null; po: boolean;
  own: Record<string, number>; par: Record<string, { q: number; t: boolean }>; sells: string[]; app: Record<string, number> };
type Data = { branches: Br[]; fams: Fam[]; items: It[]; can_edit: boolean; can_fam: boolean; at: string };

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const n = (x: number | undefined) => (x == null ? "—" : String(Math.round(x * 100) / 100));
const EVERY = 15; // ثانية

export default function Board() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [grp, setGrp] = useState("");
  const [br, setBr] = useState("");
  const [show, setShow] = useState("");
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const prev = useRef<Map<string, number>>(new Map());

  const load = useCallback(async () => {
    const { data, error } = await supabaseBrowser().rpc("market_board");
    if (error) return setErr(error.message.replace(/^.*?ERROR:\s*/, ""));
    const x = data as Data;
    // الخانات اللي اتغيّرت من آخر تحديث بتنوّر
    const cur = new Map<string, number>(); const ch = new Set<string>();
    for (const it of x.items) for (const b of x.branches) {
      const vals: [string, number | undefined][] = [[`o${it.id}${b.id}`, it.own[b.id]], [`a${it.id}${b.id}`, it.app[b.id]], [`p${it.id}${b.id}`, b.ploc ? it.par[b.ploc]?.q : undefined]];
      for (const [k, v] of vals) { const vv = v ?? 0; cur.set(k, vv); if (prev.current.size && prev.current.get(k) !== vv) ch.add(k); }
    }
    prev.current = cur; setFlash(ch); setD(x); setErr(null);
    if (ch.size) setTimeout(() => setFlash(new Set()), 6000);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, EVERY * 1000); return () => clearInterval(t); }, [load]);

  const fams = d?.fams ?? [];
  const groups = fams.filter((f) => !f.parent);
  const famName = (id: number | null) => fams.find((f) => f.id === id)?.name ?? "";
  const branches = (d?.branches ?? []).filter((b) => !br || b.id === br);
  const rows = useMemo(() => {
    if (!d) return [];
    const k = norm(q);
    return d.items.filter((it) => {
      if (k && !norm(`${it.name} ${it.code ?? ""}`).includes(k)) return false;
      const g = it.grp ?? it.fam;
      if (grp && String(g) !== grp && String(it.fam) !== grp) return false;
      const bs = branches;
      if (show === "noapp" && !bs.some((b) => !(it.app[b.id] > 0))) return false;
      if (show === "zero" && !bs.some((b) => !(it.own[b.id] > 0))) return false;
      if (show === "partner" && !bs.some((b) => b.ploc && it.sells.includes(b.ploc))) return false;
      if (show === "nofam" && it.fam) return false;
      if (show === "nosub" && it.fam && d.fams.find((f) => f.id === it.fam)?.parent) return false;
      return true;
    });
  }, [d, q, grp, show, branches]);

  const setPartner = async (it: It, b: Br, v: string) => {
    if (!b.ploc || v === "") return;
    const { error } = await supabaseBrowser().rpc("stock_set", { p_item: it.id, p_loc: b.ploc, p_qty: Number(v), p_reason: "تعديل من صفحة كميات السوبر ماركت" });
    setMsg(error ? `❌ ${it.name}: ${error.message.replace(/^.*?ERROR:\s*/, "")}` : `✓ ${it.name}: رصيد ${b.pname} أصبح ${v}`);
    load();
  };
  const setFam = async (it: It, fam: string) => {
    const { error } = await supabaseBrowser().rpc("market_set_family", { p_item: it.id, p_family: fam ? Number(fam) : null });
    setMsg(error ? `❌ ${it.name}: ${error.message.replace(/^.*?ERROR:\s*/, "")}` : `✓ ${it.name}: أصبح القسم ${famName(fam ? Number(fam) : null) || "من غير قسم"}`);
    load();
  };

  if (err) return <div className="badmsg">{err}</div>;
  if (!d) return <div className="card muted">جارٍ التحميل…</div>;
  return (
    <>
      <div className="card row" style={{ alignItems: "end", position: "sticky", top: 0, zIndex: 3 }}>
        <label className="fld" style={{ flex: 2 }}>بحث (اسم أو كود)<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اكتب أي جزء من الاسم" autoFocus /></label>
        <label className="fld">القسم<select value={grp} onChange={(e) => setGrp(e.target.value)}><option value="">الكل</option>{groups.map((g) => <optgroup key={g.id} label={g.name}><option value={g.id}>{g.name} (كله)</option>{fams.filter((f) => f.parent === g.id).map((f) => <option key={f.id} value={f.id}>— {f.name}</option>)}</optgroup>)}</select></label>
        <label className="fld">الفرع<select value={br} onChange={(e) => setBr(e.target.value)}><option value="">كل الفروع</option>{d.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="fld">اعرض<select value={show} onChange={(e) => setShow(e.target.value)}><option value="">كل الأصناف</option><option value="noapp">غير ظاهر في التطبيق</option><option value="zero">رصيدنا صفر</option><option value="partner">يُباع عند الشريك</option><option value="nofam">من غير قسم</option><option value="nosub">من غير قسم فرعي</option></select></label>
        <div className="muted" style={{ fontSize: 12 }}>{rows.length} صنف · يُحدَّث كل {EVERY} ثانية · آخر تحديث {new Date(d.at).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo" })}</div>
      </div>
      {msg && <div className={msg.startsWith("❌") ? "badmsg" : "okmsg"} style={{ marginBottom: 8 }}>{msg}</div>}
      <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>«عندنا» = رصيد السوبر ماركت الخاص بنا في الفرع، يتغيّر بالاستلام والبيع والجرد فقط. «الشريك» يُعدَّل يدوياً هنا (اكتب الرقم واضغط Enter). «التطبيق» = ما يراه العميل متاحاً. الخانة التي تضيء بالأصفر تغيّرت الآن.</div>
      <div className="card" style={{ overflowX: "auto", padding: 0 }}>
        <table style={{ minWidth: 700 }}>
          <thead style={{ position: "sticky", top: 0 }}>
            <tr><th rowSpan={2}>الصنف</th><th rowSpan={2}>القسم</th>{branches.map((b) => <th key={b.id} colSpan={b.ploc ? 3 : 2} style={{ textAlign: "center" }}>{b.name}</th>)}</tr>
            <tr>{branches.map((b) => [<th key={`${b.id}o`} className="num">عندنا</th>, b.ploc ? <th key={`${b.id}p`} className="num" title={b.pname ?? ""}>الشريك</th> : null, <th key={`${b.id}a`} className="num">التطبيق</th>])}</tr>
          </thead>
          <tbody>{rows.slice(0, 600).map((it) => (
            <tr key={it.id}>
              <td style={{ minWidth: 200 }}><div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>{it.photo ? <img src={it.photo} alt="" style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 8 }} /> : <span style={{ width: 34 }} />}<div><b>{it.name}</b><div className="muted num" style={{ fontSize: 12 }}>{it.code ?? ""}{it.po ? " · شريك فقط" : ""}</div></div></div></td>
              <td>{d.can_fam
                ? <select value={it.fam ?? ""} onChange={(e) => setFam(it, e.target.value)} style={{ height: 34, minWidth: 150 }}><option value="">— من غير قسم —</option>{groups.map((g) => <optgroup key={g.id} label={g.name}><option value={g.id}>{g.name}</option>{fams.filter((f) => f.parent === g.id).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>)}</select>
                : <span>{famName(it.fam)}</span>}</td>
              {branches.map((b) => {
                const k = `${it.id}${b.id}`; const hl = (x: string) => (flash.has(x + k) ? { background: "#fff3bf" } : undefined);
                const sells = b.ploc && it.sells.includes(b.ploc);
                return [
                  <td key={`${k}o`} className="num" style={hl("o")}>{n(it.own[b.id])}</td>,
                  b.ploc ? <td key={`${k}p`} className="num" style={hl("p")}>{sells && d.can_edit
                    ? <input key={`${it.par[b.ploc]?.q ?? ""}`} defaultValue={it.par[b.ploc]?.q ?? ""} inputMode="decimal" dir="ltr" placeholder={it.par[b.ploc]?.t ? "" : "غير متابَع"} style={{ width: 80, height: 32 }}
                        onKeyDown={(e) => { if (e.key === "Enter") setPartner(it, b, (e.target as HTMLInputElement).value); }} onBlur={(e) => { if (e.target.value !== String(it.par[b.ploc!]?.q ?? "")) setPartner(it, b, e.target.value); }} />
                    : sells ? n(it.par[b.ploc]?.q) : <span className="muted">—</span>}</td> : null,
                  <td key={`${k}a`} className="num" style={{ ...hl("a"), color: it.app[b.id] > 0 ? undefined : "var(--bad)", fontWeight: 700 }}>{it.app[b.id] == null ? "غير ظاهر" : n(it.app[b.id])}</td>,
                ];
              })}
            </tr>))}</tbody>
        </table>
        {rows.length > 600 && <div className="muted" style={{ padding: 8 }}>يعرض أول 600 — اكتب في البحث أو اختر قسماً.</div>}
      </div>
    </>
  );
}
