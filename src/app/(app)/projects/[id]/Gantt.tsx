"use client";
import { D_ST, dm, today } from "../ui";
import type { Del, Ms, Ph, Prj } from "./ProjectApp";

const DAY = 864e5;
const t = (s: string | null | undefined) => (s ? new Date(`${s.slice(0, 10)}T00:00:00Z`).getTime() : null);

/** الخط الزمني (جانت): كل مرحلة ومخرج شريط من بدايته لموعده، بلون حالته، وخط أحمر لليوم والمعالم ◆ */
export default function Gantt({ p, dels, phases, ms, name, open }: { p: Prj; dels: Del[]; phases: Ph[]; ms: Ms[]; name: (u: string | null) => string; open: (id: number) => void }) {
  const now = t(today())!;
  const all = [t(p.starts) ?? t(p.created_at), t(p.due), now, ...dels.flatMap((d) => [t(d.due), t(d.created_at)]), ...phases.flatMap((x) => [t(x.starts), t(x.due)]), ...ms.map((m) => t(m.due))].filter((x): x is number => x != null);
  const a = Math.min(...all), b = Math.max(...all) + DAY, span = Math.max(DAY, b - a);
  const pc = (x: number) => Math.max(0, Math.min(100, ((x - a) / span) * 100));
  // علامات الأسابيع
  const ticks: number[] = []; for (let x = a; x <= b; x += (span > 70 * DAY ? 14 : 7) * DAY) ticks.push(x);

  const Row = ({ label, sub, from, to, color, strong, faded, onClick }: { label: string; sub?: string; from: number | null; to: number | null; color: string; strong?: boolean; faded?: boolean; onClick?: () => void }) => {
    const s = pc(from ?? a), e = Math.max(pc((to ?? from ?? a) + DAY), s + 1.5);
    return (
      <div className={`g-row${onClick ? " click" : ""}`} onClick={onClick}>
        <div className="g-lab"><span className={strong ? "g-ph" : ""}>{label}</span>{sub && <small>{sub}</small>}</div>
        <div className="g-trk">
          <i style={{ insetInlineStart: `${s}%`, width: `${e - s}%`, background: color, opacity: faded ? 0.45 : 1, height: strong ? 8 : 16 }} />
        </div>
      </div>
    );
  };
  const noPhase = dels.filter((d) => !d.phase_id || !phases.some((x) => x.id === d.phase_id));
  const end = (d: Del) => t(d.due) ?? t(d.created_at) ?? now;
  const start = (d: Del) => Math.min(t(d.created_at) ?? now, end(d));

  return (
    <div className="box gantt">
      <div className="g-row g-head">
        <div className="g-lab"><b>المرحلة / المخرج</b></div>
        <div className="g-trk">
          {ticks.map((x) => <span key={x} className="g-tick" style={{ insetInlineStart: `${pc(x)}%` }}>{dm(new Date(x).toISOString())}</span>)}
        </div>
      </div>
      <div className="g-body">
        <div className="g-today" style={{ insetInlineStart: `calc(var(--lab) + (100% - var(--lab)) * ${pc(now) / 100})` }}><span>اليوم</span></div>
        {phases.map((ph) => (
          <div key={ph.id}>
            {(() => {
              // المرحلة من غير تواريخ: شريطها من أول مخرج فيها لآخر موعد
              const D = dels.filter((d) => d.phase_id === ph.id);
              const f = t(ph.starts) ?? (D.length ? Math.min(...D.map(start)) : null);
              const e = t(ph.due) ?? (D.length ? Math.max(...D.map(end)) : null);
              return <Row label={ph.name} sub={f != null ? `${dm(new Date(f).toISOString())} ← ${dm(e != null ? new Date(e).toISOString() : null)}` : "بدون مواعيد"} from={f} to={e} color={f != null ? "var(--ink)" : "transparent"} strong />;
            })()}
            {dels.filter((d) => d.phase_id === ph.id).map((d) => (
              <Row key={d.id} label={d.title} sub={`${name(d.assignee) || "بدون مسؤول"} · ${dm(d.due)}`} from={start(d)} to={end(d)} color={D_ST[d.status]?.[1] ?? "var(--muted)"} faded={d.status === "accepted"} onClick={() => open(d.id)} />
            ))}
          </div>
        ))}
        {noPhase.length > 0 && (
          <div>
            {phases.length > 0 && <Row label="بدون مرحلة" from={null} to={null} color="transparent" strong />}
            {noPhase.map((d) => (
              <Row key={d.id} label={d.title} sub={`${name(d.assignee) || "بدون مسؤول"} · ${dm(d.due)}`} from={start(d)} to={end(d)} color={D_ST[d.status]?.[1] ?? "var(--muted)"} faded={d.status === "accepted"} onClick={() => open(d.id)} />
            ))}
          </div>
        )}
        {ms.map((m) => (
          <div key={m.id} className="g-row">
            <div className="g-lab"><span>◆ {m.title}</span><small>{m.reached_at ? "تحقق ✓" : dm(m.due)}</small></div>
            <div className="g-trk">{m.due && <span className="g-ms" style={{ insetInlineStart: `${pc(t(m.due)!)}%`, color: m.reached_at ? "var(--good)" : t(m.due)! < now ? "var(--bad)" : "var(--ink)" }}>◆</span>}</div>
          </div>
        ))}
        {!dels.length && !phases.length && <div className="sub" style={{ padding: 12 }}>لا توجد مراحل ولا مخرجات بعد.</div>}
      </div>
      <div className="row" style={{ marginTop: 10, gap: 12, fontSize: 12 }}>
        {Object.entries(D_ST).map(([k, [l, c]]) => <span key={k} className="row" style={{ gap: 4 }}><i style={{ width: 12, height: 12, borderRadius: 3, background: c, display: "inline-block" }} />{l}</span>)}
        <span className="row" style={{ gap: 4 }}><i style={{ width: 2, height: 12, background: "var(--bad)", display: "inline-block" }} />اليوم</span>
      </div>
    </div>
  );
}
