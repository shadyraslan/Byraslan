"use client";
import "../../projects/pm.css";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { boxSn } from "@/lib/scan";
import { putBoxes, putBulk, putWaste } from "./actions";

export type Box = { sn: number; item_id: number; name: string; unit: string; weight: number; packed_at: string | null; expires_at: string | null; prod_order: string | null };
export type Store = { id: string; name: string; store_kind: string | null; temp: string | null; items: number; qty: number };
export type Log = { at: string; who: string | null; item: string; unit: string; qty: number; store: string; reason: string; box_sn: number | null };
type It = { id: number; name: string; unit: string; kind: string };
export type Waste = { order_id: number; step: number; no: number; item: string; section: string | null; waste: number; reason: string | null; ended_at: string };

const IC: Record<string, string> = { raw_meat: "🥩", veg: "🥬", spice: "🧂", consumables: "📦", wip: "⚙️", finished: "✅", waste: "🗑", cold: "❄️", other: "🏷" };
const TC: Record<string, string> = { chill: "#0891b2", freeze: "#2563eb", normal: "var(--line)" };
const kg = (x: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(x);
const tm = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** تابلت التسكين: امسح العلب (أو اختارها) ← اختار المخزن ← سكّن. وتبويب للوزن من الأقسام (تحت التشغيل / هالك) والسجل. */
export default function Putaway({ boxes, stores, sections, items, log, waste }: { boxes: Box[]; stores: Store[]; sections: { id: string; name: string }[]; items: It[]; log: Log[]; waste: Waste[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [tab, setTab] = useState<"boxes" | "bulk" | "log">("boxes");
  const [pick, setPick] = useState<number[]>([]);
  const [to, setTo] = useState(stores.find((s) => s.store_kind === "finished")?.id ?? stores[0]?.id ?? "");
  const [scan, setScan] = useState("");
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), toast.err ? 5000 : 2500); return () => clearTimeout(id); }, [toast]);
  useEffect(() => { if (tab === "boxes") scanRef.current?.focus(); }, [tab]);

  const groups = useMemo(() => {
    const m = new Map<number, { name: string; unit: string; L: Box[] }>();
    for (const b of boxes) { const g = m.get(b.item_id) ?? { name: b.name, unit: b.unit, L: [] }; g.L.push(b); m.set(b.item_id, g); }
    return [...m.entries()];
  }, [boxes]);
  const toggle = (sn: number) => setPick((p) => (p.includes(sn) ? p.filter((x) => x !== sn) : [...p, sn]));
  const picked = boxes.filter((b) => pick.includes(b.sn));
  const extra = pick.filter((sn) => !boxes.some((b) => b.sn === sn)); // علب من مخزن تاني (نقل)
  const dst = stores.find((s) => s.id === to);

  const onScan = () => {
    const sn = boxSn(scan);
    setScan("");
    if (!sn) return setToast({ t: "هذا الكود ليس كود علبة", err: true });
    if (pick.includes(sn)) return setToast({ t: `#${sn} تم اختيارها من قبل` });
    setPick((p) => [...p, sn]);
    setToast({ t: boxes.some((b) => b.sn === sn) ? `✓ #${sn}` : `#${sn} — ستُنقل من مخزنها للمخزن الذي ستختاره` });
  };
  const go = () => start(async () => {
    const r = await putBoxes(pick, to);
    if (r.err) return setToast({ t: r.err, err: true });
    const sk = r.skipped ?? [];
    setToast({ t: `تم تسكين ${r.moved} علبة في ${dst?.name}${sk.length ? ` — ${sk.length} لم يتم تسكينها: ${sk.map((s) => `#${s.sn} ${s.why}`).join("، ")}` : ""}`, err: sk.length > 0 && !r.moved });
    setPick(sk.map((s) => s.sn).filter((sn) => boxes.some((b) => b.sn === sn)));
    router.refresh();
    scanRef.current?.focus();
  });

  const StorePick = ({ only }: { only?: string[] }) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
      {stores.filter((s) => !only || only.includes(s.store_kind ?? "other")).map((s) => (
        <button key={s.id} onClick={() => setTo(s.id)} style={{
          textAlign: "start", padding: "10px 12px", borderRadius: 14, cursor: "pointer", font: "inherit", color: "var(--ink)",
          border: `2px solid ${to === s.id ? "var(--y)" : TC[s.temp ?? "normal"] ?? "var(--line)"}`,
          background: to === s.id ? "color-mix(in srgb, var(--y) 18%, var(--panel))" : "var(--panel)", minHeight: 64,
        }}>
          <div style={{ fontSize: 20 }}>{IC[s.store_kind ?? "other"] ?? "🏷"}</div>
          <b style={{ fontSize: 13.5, lineHeight: 1.35, display: "block" }}>{s.name}</b>
          <span className="sub" style={{ fontSize: 11.5 }}>{s.temp === "freeze" ? "تجميد" : s.temp === "chill" ? "تبريد" : "عادي"} — {s.items} صنف</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="pm">
      <div className="hd">
        <div><h1>🏬 التسكين</h1><div className="sub">العلب المغلّفة توضع في مخزنها — وتحت التشغيل والهالك من الأقسام بالوزن</div></div>
        <Link className="b sm" href="/stock/stores">المخازن</Link>
      </div>
      <div className="chips">
        <button className={`chip${tab === "boxes" ? " on" : ""}`} onClick={() => setTab("boxes")}>📦 علب في الانتظار <span className="n">{boxes.length}</span></button>
        <button className={`chip${tab === "bulk" ? " on" : ""}`} onClick={() => setTab("bulk")}>⚖️ بالوزن من الأقسام{waste.length > 0 && <span className="n">{waste.length} هالك</span>}</button>
        <button className={`chip${tab === "log" ? " on" : ""}`} onClick={() => setTab("log")}>🕘 السجل</button>
      </div>

      {tab === "boxes" && (
        <>
          <div className="box">
            <h3>١. امسح العلب أو اختارها</h3>
            <input ref={scanRef} value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onScan()}
              placeholder="📷 امسح كود العلبة هنا (أو اكتب رقمها واضغط Enter)" inputMode="numeric" style={{ fontSize: 17 }} />
            <div className="sub" style={{ marginTop: 6 }}>يمكنك أيضاً مسح علبة في أي مخزن آخر داخل المصنع لنقلها.</div>
            {extra.length > 0 && <div className="row" style={{ marginTop: 8 }}>{extra.map((sn) => <span key={sn} className="tag blue">#{sn} نقل <a onClick={() => toggle(sn)} style={{ cursor: "pointer" }}>✕</a></span>)}</div>}
          </div>

          {groups.map(([id, g]) => {
            const all = g.L.every((b) => pick.includes(b.sn));
            return (
              <div key={id} className="box">
                <h3>
                  <span>{g.name} <span className="sub">{g.L.length} علبة — {kg(g.L.reduce((a, b) => a + Number(b.weight), 0))} {g.unit}</span></span>
                  <button className={`b sm${all ? " k" : ""}`} onClick={() => setPick((p) => all ? p.filter((x) => !g.L.some((b) => b.sn === x)) : [...new Set([...p, ...g.L.map((b) => b.sn)])])}>{all ? "✓ الكل" : "اختار الكل"}</button>
                </h3>
                <div className="row">
                  {g.L.map((b) => (
                    <button key={b.sn} onClick={() => toggle(b.sn)} className={`chip${pick.includes(b.sn) ? " on" : ""}`} title={b.packed_at ? tm(b.packed_at) : ""}>
                      #{b.sn} · {kg(Number(b.weight))}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {!boxes.length && <div className="box empty"><b>لا توجد علب في انتظار التسكين 👌</b>كل ما تم تغليفه تم تسكينه.</div>}

          <div className="box">
            <h3>٢. أين ستوضع؟</h3>
            {StorePick({ only: ["finished", "cold", "wip", "waste", "other"] })}
          </div>
          <div style={{ position: "sticky", bottom: 12, zIndex: 30 }}>
            <button className="b y" style={{ width: "100%", minHeight: 58, fontSize: 17, boxShadow: "0 12px 26px -10px rgba(0,0,0,.6)" }} disabled={busy || !pick.length || !to} onClick={go}>
              {busy ? "جارٍ التسكين…" : pick.length ? `سكّن ${pick.length} علبة${picked.length ? ` (${kg(picked.reduce((a, b) => a + Number(b.weight), 0))} كجم)` : ""} ← ${dst?.name ?? ""}` : "اختار علب الأول"}
            </button>
          </div>
        </>
      )}

      {tab === "bulk" && <><WastePending waste={waste} stores={stores} say={(t, err) => setToast({ t, err })} /><Bulk sections={sections} items={items} stores={stores} to={to} say={(t, err) => setToast({ t, err })} /></>}

      {tab === "log" && (
        <div className="box">
          <h3>آخر ما تم تسكينه</h3>
          {log.map((l, i) => (
            <div key={i} className="it" style={{ cursor: "default" }}>
              <div className="sp"><b>{l.item}</b> <span className="sub">{kg(Number(l.qty))} {l.unit}{l.box_sn ? ` — علبة #${l.box_sn}` : ""}</span>
                <div className="sub" style={{ fontSize: 12 }}>← {l.store} — {l.reason}</div></div>
              <span className="sub" style={{ fontSize: 12, textAlign: "end" }}>{l.who ?? ""}<br />{tm(l.at)}</span>
            </div>
          ))}
          {!log.length && <div className="empty">لا يوجد تسكين بعد.</div>}
        </div>
      )}
      {toast && <div className={`toast${toast.err ? " err" : ""}`}>{toast.t}</div>}
    </div>
  );
}

function Bulk({ sections, items, stores, to, say }: { sections: { id: string; name: string }[]; items: It[]; stores: Store[]; to: string; say: (t: string, err?: boolean) => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [kind, setKind] = useState<"wip" | "waste">("wip");
  const [sec, setSec] = useState(sections[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [item, setItem] = useState<It | null>(null);
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [dest, setDest] = useState(stores.find((s) => s.store_kind === kind)?.id ?? to);
  useEffect(() => setDest(stores.find((s) => s.store_kind === kind)?.id ?? to), [kind, stores, to]);
  const L = q ? items.filter((i) => i.name.includes(q)).slice(0, 30) : [];
  const save = () => start(async () => {
    if (!item) return say("اختار الصنف", true);
    const r = await putBulk({ section: sec, item: item.id, qty: Number(qty), kind, to: dest, note });
    if (r.err) return say(r.err, true);
    say(`تم تسجيل ${qty} ${item.unit} ${kind === "wip" ? "تحت التشغيل" : "هالك"} في ${stores.find((s) => s.id === dest)?.name}`);
    setQty(""); setNote(""); setItem(null); setQ("");
    router.refresh();
  });
  return (
    <>
      <div className="box" style={{ display: "grid", gap: 10 }}>
        <div className="seg" style={{ justifySelf: "start" }}>
          <button className={kind === "wip" ? "on" : ""} onClick={() => setKind("wip")}>⚙️ تحت التشغيل</button>
          <button className={kind === "waste" ? "on" : ""} onClick={() => setKind("waste")}>🗑 هالك</button>
        </div>
        <label className="f">قادم من قسم
          <div className="chips" style={{ flexWrap: "wrap" }}>{sections.map((s) => <button key={s.id} className={`chip${sec === s.id ? " on" : ""}`} onClick={() => setSec(s.id)}>{s.name}</button>)}</div>
        </label>
        <label className="f">الصنف
          {item ? (
            <div className="row"><span className="tag" style={{ fontSize: 15, padding: "6px 10px" }}>{item.name}</span><button className="b ghost sm" onClick={() => setItem(null)}>غيّر</button></div>
          ) : (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 اكتب اسم الصنف (قطعيات، صدور، كفتة…)" />
              {L.length > 0 && <div className="people">{L.map((i) => <div key={i.id} className="person" onClick={() => setItem(i)}><b className="sp">{i.name}</b><span className="sub">{i.unit}</span></div>)}</div>}
            </>
          )}
        </label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <label className="f" style={{ flex: 1 }}>الوزن ({item?.unit ?? "كجم"})<input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" placeholder="0.000" style={{ fontSize: 20, fontWeight: 800 }} /></label>
          <label className="f" style={{ flex: 2 }}>ملاحظة{kind === "waste" ? " (السبب)" : ""}<input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "waste" ? "عظم، دهن، تالف…" : ""} /></label>
        </div>
      </div>
      <div className="box">
        <h3>أين سيوضع؟</h3>
        <BulkPick stores={stores} dest={dest} setDest={setDest} />
      </div>
      <div style={{ position: "sticky", bottom: 12, zIndex: 30 }}>
        <button className="b y" style={{ width: "100%", minHeight: 58, fontSize: 17 }} disabled={busy || !item || !qty || !dest} onClick={save}>
          {busy ? "جارٍ التسجيل…" : `سجّل ${qty || "…"} ${item?.unit ?? ""} ${kind === "wip" ? "تحت التشغيل" : "هالك"} ← ${stores.find((s) => s.id === dest)?.name ?? ""}`}
        </button>
      </div>
    </>
  );
}

function BulkPick({ stores, dest, setDest }: { stores: Store[]; dest: string; setDest: (s: string) => void }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
      {stores.map((s) => (
        <button key={s.id} onClick={() => setDest(s.id)} style={{
          textAlign: "start", padding: "10px 12px", borderRadius: 14, cursor: "pointer", font: "inherit", color: "var(--ink)",
          border: `2px solid ${dest === s.id ? "var(--y)" : TC[s.temp ?? "normal"] ?? "var(--line)"}`,
          background: dest === s.id ? "color-mix(in srgb, var(--y) 18%, var(--panel))" : "var(--panel)", minHeight: 60,
        }}>
          <div style={{ fontSize: 18 }}>{IC[s.store_kind ?? "other"] ?? "🏷"}</div>
          <b style={{ fontSize: 13, lineHeight: 1.35, display: "block" }}>{s.name}</b>
        </button>
      ))}
    </div>
  );
}

function WastePending({ waste, stores, say }: { waste: Waste[]; stores: Store[]; say: (t: string, err?: boolean) => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [w, setW] = useState<Record<string, string>>({});
  const ws = stores.find((s) => s.store_kind === "waste")?.id ?? "donate";
  if (!waste.length) return null;
  return (
    <div className="box" style={{ borderColor: "#d97706" }}>
      <h3>🗑 هالك في انتظار الاستلام من الأقسام <span className="sub">{waste.length}</span></h3>
      {waste.map((x) => {
        const k = `${x.order_id}-${x.step}`;
        return (
          <div key={k} className="it" style={{ cursor: "default", flexWrap: "wrap" }}>
            <div className="sp" style={{ minWidth: 170 }}><b>{x.section}</b> <span className="sub">— أمر #{x.no} {x.item}</span>
              <div className="sub" style={{ fontSize: 12 }}>القسم كتب {kg(Number(x.waste))} كجم{x.reason ? ` (${x.reason})` : ""} — {tm(x.ended_at)}</div></div>
            <input value={w[k] ?? String(x.waste)} onChange={(e) => setW({ ...w, [k]: e.target.value })} inputMode="decimal" style={{ width: 90, minHeight: 40 }} />
            <button className="b y sm" disabled={busy} onClick={() => start(async () => {
              const r = await putWaste(x.order_id, x.step, Number(w[k] ?? x.waste), ws);
              if (r.err) return say(r.err, true);
              say(`تم استلام هالك ${x.section} في مخزن الهالك`);
              router.refresh();
            })}>استلمت</button>
          </div>
        );
      })}
      <div className="sub" style={{ marginTop: 6 }}>ازن الهالك واكتب الوزن الحقيقي — إذا كان مختلفاً عمّا كتبه القسم يُسجَّل الفرق.</div>
    </div>
  );
}
