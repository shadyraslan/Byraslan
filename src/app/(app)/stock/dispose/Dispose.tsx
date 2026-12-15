"use client";
import { useState, useTransition } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import ScanInput from "@/components/ScanInput";
import { boxSn } from "@/lib/scan";
import { checkBox, type BoxInfo } from "../../transfers/actions";
import { disposeBoxes } from "../../boxes/actions";

type Loc = { id: string; name: string };
const WASTE = ["انتهت الصلاحية", "تلف في التخزين", "مرتجع عميل تالف", "عطل ثلاجة", "سبب آخر"];
const DON = ["قربت تخلص وسليمة", "مرتجع عميل سليم", "طلب رُفض على الباب", "زيادة عن البيع", "سبب آخر"];

export default function Dispose({ locs, canWaste, canDonate, wdays }: { locs: Loc[]; canWaste: boolean; canDonate: boolean; wdays: number }) {
  const sb = supabaseBrowser();
  const [loc, setLoc] = useState(locs[0]?.id ?? "");
  const [kind, setKind] = useState<"waste" | "donate">(canWaste ? "waste" : "donate");
  const [why, setWhy] = useState((canWaste ? WASTE : DON)[0]);
  const [boxes, setBoxes] = useState<BoxInfo[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const W = kind === "waste" ? WASTE : DON;

  const onScan = (raw: string) => {
    const sn = boxSn(raw);
    if (!sn) return setMsg({ ok: false, t: `"${raw}" ليس ملصق علبة` });
    if (boxes.some((b) => b.sn === sn)) return setMsg({ ok: false, t: `#${sn} تم مسحها من قبل` });
    start(async () => {
      const r = await checkBox(sn, loc);
      if (!r.ok && !(kind === "waste" && /صلاحيتها خلصت|انتهت صلاحيتها/.test(r.error))) { setMsg({ ok: false, t: r.error }); return; }
      const box = r.ok ? r.box : { sn, item: "علبة انتهت صلاحيتها", weight: 0, unit: "" };
      setBoxes((L) => [box, ...L]);
      setMsg({ ok: true, t: `✓ #${sn} ${box.item}` });
    });
  };

  const all = () =>
    start(async () => {
      const { data, error } = await sb.rpc("dispose_due", { p_loc: loc });
      if (error) { setMsg({ ok: false, t: error.message.replace(/^.*?ERROR:\s*/, "") }); return; }
      const L = (data ?? []) as { sn: number; item: string; weight: number; unit: string; expired: boolean }[];
      if (!L.length) { setMsg({ ok: true, t: `لا توجد أطباق انتهت صلاحيتها أو متبقٍ لها ${wdays} يوم أو أقل في هذا المكان` }); return; }
      setBoxes(L.map((b) => ({ sn: b.sn, item: `${b.item}${b.expired ? " (منتهية)" : " (قربت)"}`, weight: b.weight, unit: b.unit })));
      setMsg({ ok: true, t: `${L.length} طبق جاهزين — راجعهم ودوس الزرار الأصفر` });
    });

  const go = () =>
    start(async () => {
      const r = await disposeBoxes(loc, kind, boxes.map((b) => b.sn), why);
      if (!r.ok) { setMsg({ ok: false, t: r.error }); return; }
      setBoxes([]);
      setMsg({ ok: true, t: `${r.n} علبة ${kind === "waste" ? "تم التسجيل كهالك" : "تم التحويل لمخزن التبرعات"}` });
    });

  return (
    <>
      <div className="card">
        <div className="grid2">
          <label className="fld">من<select value={loc} onChange={(e) => { setLoc(e.target.value); setBoxes([]); }}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="fld">إلى<select value={kind} onChange={(e) => { const k = e.target.value as "waste" | "donate"; setKind(k); setWhy((k === "waste" ? WASTE : DON)[0]); }}>
            {canWaste && <option value="waste">🗑 هالك (إعدام)</option>}
            {canDonate && <option value="donate">🤲 مخزن التبرعات</option>}
          </select></label>
          <label className="fld">السبب<select value={why} onChange={(e) => setWhy(e.target.value)}>{W.map((w) => <option key={w}>{w}</option>)}</select></label>
        </div>
      </div>
      <div className="card" style={{ border: "2px solid var(--y)" }}>
        <h2>امسح العلب <span className="pill num">{boxes.length}</span></h2>
        <ScanInput onScan={onScan} placeholder="امسح QR العلبة أو اكتب رقمها" />
        <button className="btn" onClick={all} disabled={pending || !loc} style={{ height: 44, justifySelf: "start" }}>📋 سجل كل الأطباق المنتهية أو المتبقي لها {wdays} يوم أو أقل</button>
        {msg && <div className={msg.ok ? "okmsg" : "badmsg"}>{msg.t}</div>}
        <div className="row" style={{ gap: 6 }}>{boxes.map((b) => <span key={b.sn} className="pill">#{b.sn} {b.item} <button className="btn" style={{ height: 22, padding: "0 6px", marginInlineStart: 4 }} onClick={() => setBoxes((L) => L.filter((x) => x.sn !== b.sn))}>✕</button></span>)}</div>
        <button className="btn pri" onClick={go} disabled={pending || !boxes.length} style={{ height: 48 }}>{kind === "waste" ? `سجّل ${boxes.length} علبة هالك` : `حوّل ${boxes.length} علبة للتبرعات`}</button>
      </div>
    </>
  );
}
