"use client";
import { useState, useTransition } from "react";
import { QRCodeSVG } from "qrcode.react";
import ScanInput from "@/components/ScanInput";
import { useRouter } from "next/navigation";
import { packBox, packFinish, packUndo, type Packed } from "./actions";

export type Ready = { id: number; no: number; item_name: string; qty: number; boxes: number; from_room: number | null; room_name: string | null; packed_weight: number; avg_box: number | null; unit?: string };
const r1 = (n: number) => Math.round(n * 100) / 100;

const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB") : "—");

export default function PackStation({ ready }: { ready: Ready[] }) {
  const router = useRouter();
  const [order, setOrder] = useState<number | null>(null);
  const [boxes, setBoxes] = useState<Packed[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [auto, setAuto] = useState(true);
  const [label, setLabel] = useState<Packed | null>(null);
  const [pending, start] = useTransition();

  const print = (b: Packed) => {
    setLabel(b);
    setTimeout(() => window.print(), 60);
  };

  const onScan = (code: string) =>
    start(async () => {
      const r = await packBox(code, order);
      if (!r.ok) {
        setMsg({ ok: false, t: r.error });
        try { navigator.vibrate?.(200); } catch {}
        return;
      }
      setBoxes((L) => [r.box, ...L].slice(0, 50));
      setMsg({ ok: true, t: `علبة #${r.box.sn} — ${r.box.item_name} — ${r.box.weight} ${r.box.unit}` });
      if (auto) print(r.box);
      router.refresh(); // الفاضل من الأمر ينقص على طول
    });

  const undo = (b: Packed) => start(async () => {
    if (!confirm(`تمسح علبة #${b.sn} (${b.item_name} ${b.weight} ${b.unit})؟ سيخرج رصيدها من المصنع`)) return;
    const r = await packUndo(b.sn);
    setMsg(r.ok ? { ok: true, t: r.msg } : { ok: false, t: r.error });
    if (r.ok) { setBoxes((L) => L.filter((x) => x.sn !== b.sn)); router.refresh(); }
  });
  const sel = ready.find((o) => o.id === order) ?? null;
  const selLeft = sel && sel.from_room != null ? r1(sel.from_room - sel.packed_weight) : null;
  const selExp = sel && sel.from_room && sel.avg_box ? Math.round(sel.from_room / sel.avg_box) : null;
  return (
    <>
      {ready.length > 0 && (
        <div className="card noprint" style={{ overflowX: "auto" }}>
          <h2>جاهز للتغليف من الغرف</h2>
          <table>
            <thead><tr><th>الأمر</th><th>الصنف</th><th>طالع من آخر غرفة</th><th>المتوقع</th><th>تم التغليف</th><th>المتبقي</th></tr></thead>
            <tbody>{ready.map((o) => {
              const exp = o.from_room && o.avg_box ? Math.round(o.from_room / o.avg_box) : null;
              const left = o.from_room != null ? r1(o.from_room - o.packed_weight) : null;
              return (
                <tr key={o.id} onClick={() => setOrder(o.id)} style={{ cursor: "pointer", background: order === o.id ? "var(--sunk)" : undefined }}>
                  <td className="num">#{o.no}</td><td><b>{o.item_name}</b></td>
                  <td className="num">{o.from_room != null ? <>{r1(o.from_room)} {o.unit ?? "كجم"}{o.room_name ? <div className="muted" style={{ fontSize: 12 }}>من {o.room_name}</div> : null}</> : <span className="muted">الغرفة لم تُغلق بعد</span>}</td>
                  <td className="num">{exp != null ? <b>~{exp} طبق</b> : <span className="muted">—</span>}{o.avg_box ? <div className="muted" style={{ fontSize: 12 }}>متوسط الطبق {o.avg_box}</div> : null}</td>
                  <td className="num">{o.boxes} طبق · {r1(o.packed_weight)}</td>
                  <td className="num" style={{ fontWeight: 700, color: left != null && left < -0.05 ? "var(--bad)" : undefined }}>{left != null ? <>{left}{exp != null ? ` (~${Math.max(exp - o.boxes, 0)} طبق)` : ""}</> : "—"}</td>
                </tr>);
            })}</tbody>
          </table>
          <div className="muted" style={{ fontSize: 12.5 }}>الوزن الخارج من آخر غرفة (من تابلت الغرف) والمتوقع أن يخرج كم طبق على متوسط وزن الطبق في آخر تغليفات. اضغط على أمر لتغلّف عليه.</div>
        </div>
      )}
      <div className="card noprint" style={{ border: "2px solid var(--y)" }}>
        <h2>امسح ملصق الميزان</h2>
        <div className="row">
          <label className="fld" style={{ flex: "1 1 260px" }}>تغلّف لأي أمر إنتاج؟
            <select value={order ?? ""} onChange={(e) => setOrder(e.target.value ? Number(e.target.value) : null)} style={{ height: 46 }}>
              <option value="">— من غير أمر —</option>
              {ready.map((o) => <option key={o.id} value={o.id}>#{o.no} · {o.item_name} · {o.qty} ({o.boxes} علبة حتى الآن)</option>)}
            </select>
          </label>
          {order && <button className="btn" disabled={pending} style={{ height: 46 }} onClick={() => start(async () => {
            if (!confirm("هل انتهيت من تغليف هذا الأمر؟ الوزن الخارج سيكون مجموع العلب")) return;
            const r = await packFinish(order);
            setMsg(r.ok ? { ok: true, t: `تم إغلاق الأمر — ${r.msg}` } : { ok: false, t: r.error });
            if (r.ok) { setOrder(null); router.refresh(); }
          })}>✓ خلّص تغليف الأمر</button>}
        </div>
        {sel && (
          <div className="row" style={{ gap: 18, background: "var(--sunk)", borderRadius: 12, padding: "8px 12px", fontSize: 16 }}>
            <span>تم التغليف: <b className="num">{sel.boxes} طبق · {r1(sel.packed_weight)} {sel.unit ?? "كجم"}</b></span>
            {selLeft != null && <span style={{ color: selLeft < -0.05 ? "var(--bad)" : undefined }}>المتبقي معك: <b className="num">{selLeft} {sel.unit ?? "كجم"}{selExp != null ? ` (~${Math.max(selExp - sel.boxes, 0)} طبق)` : ""}</b></span>}
          </div>
        )}
        <ScanInput onScan={onScan} placeholder="امسح ملصق الميزان — يُسجَّل تلقائياً" />
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} style={{ height: 18, width: 18 }} />
            اطبع الاستيكر منفصلاً بعد كل علبة
          </label>
          <span className="muted" style={{ fontSize: 12.5 }}>{pending ? "جارٍ التسجيل…" : `${boxes.length} علبة في هذه الوردية`}</span>
        </div>
        {msg && <div className={msg.ok ? "okmsg" : "badmsg"}>{msg.t}</div>}
      </div>

      <div className="card noprint">
        <h2>آخر العلب</h2>
        <table>
          <thead><tr><th>رقم العلبة</th><th>الصنف</th><th>الوزن</th><th>الصلاحية</th><th></th></tr></thead>
          <tbody>
            {boxes.map((b) => (
              <tr key={b.sn}>
                <td className="num"><b>#{b.sn}</b></td>
                <td>{b.item_name}</td>
                <td className="num">{b.weight} {b.unit}</td>
                <td className="num">{fmtDate(b.expires_at)}</td>
                <td className="row" style={{ gap: 4 }}><button className="btn" onClick={() => print(b)} style={{ height: 32 }}>اطبع مرة أخرى</button><button className="btn" disabled={pending} onClick={() => undo(b)} style={{ height: 32, color: "var(--bad)" }}>🗑 امسح</button></td>
              </tr>
            ))}
            {!boxes.length && <tr><td colSpan={5} className="muted">لا توجد علب بعد — امسح أول ملصق</td></tr>}
          </tbody>
        </table>
      </div>

      {label && (
        <div className="label onlyprint">
          <QRCodeSVG value={`R${label.sn}`} size={110} level="M" />
          <div className="lbtxt">
            <div className="lbsn">#{label.sn}</div>
            <div className="lbname">{label.item_name}</div>
            <div>{label.weight} {label.unit}</div>
            <div>إنتاج {new Date().toLocaleDateString("en-GB")}</div>
            <div>صلاحية {fmtDate(label.expires_at)}</div>
            <div className="lbbrand">By Raslan · Rosto&apos;s</div>
          </div>
        </div>
      )}
    </>
  );
}
