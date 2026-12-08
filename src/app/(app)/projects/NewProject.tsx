"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet, PeoplePicker, Av, COLORS, ROLES, PRIO, useAct, type Person } from "./kit";

type Mem = { user: string; role: string };
type Dl = { title: string; assignee: string; due: string; phase: string; priority: string };
const TEMPLATES: [string, string[]][] = [
  ["من غير مراحل", []],
  ["تجهيز ← تنفيذ ← تسليم", ["التجهيز", "التنفيذ", "التسليم"]],
  ["تخطيط ← تصميم ← تنفيذ ← إطلاق", ["التخطيط", "التصميم", "التنفيذ", "الإطلاق"]],
  ["افتتاح فرع", ["الموقع والعقد", "التجهيزات", "التعيين والتدريب", "الافتتاح"]],
];

/** فتح مشروع في ٣ خطوات: الأساسيات ← الفريق والأدوار ← الخطة (مراحل + مخرجات) — وكله بيتحفظ مرة واحدة */
export default function NewProject({ people, me, onClose }: { people: Person[]; me: string; onClose: () => void }) {
  const router = useRouter();
  const { act, busy, Toast, say } = useAct();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ name: "", goal: "", dept: "", starts: "", due: "", color: COLORS[0] });
  const [mem, setMem] = useState<Mem[]>([]);
  const [phases, setPhases] = useState<string[]>([]);
  const [dls, setDls] = useState<Dl[]>([]);
  const [draft, setDraft] = useState<Dl>({ title: "", assignee: "", due: "", phase: "", priority: "normal" });
  const pn = (id: string) => people.find((p) => p.id === id)?.name ?? "";
  const team = [{ user: me, role: "manager" }, ...mem];
  const toggle = (id: string) => setMem((m) => (m.some((x) => x.user === id) ? m.filter((x) => x.user !== id) : [...m, { user: id, role: "member" }]));
  const next = () => {
    if (step === 0 && f.name.trim().length < 2) return say("اكتب اسم المشروع", true);
    if (step === 0 && f.due && f.starts && f.due < f.starts) return say("آخر ميعاد قبل البداية", true);
    setStep(step + 1);
  };
  const addDl = () => {
    if (draft.title.trim().length < 2) return say("اكتب اسم المخرج", true);
    setDls([...dls, draft]);
    setDraft({ ...draft, title: "", priority: "normal" });
  };
  const create = () => {
    // المراحل الفاضية مش بتتبعت — فنعيد ترقيم مرحلة كل مخرج على اللي فاضل
    const keep = phases.map((p, i) => [p.trim(), i] as const).filter(([p]) => p.length > 1);
    const idx = (ph: string) => { const k = keep.findIndex(([, i]) => String(i) === ph); return k < 0 ? "" : String(k); };
    return act("project_create_full", { p: { ...f, members: mem, phases: keep.map(([p]) => p), deliverables: dls.map((d) => ({ ...d, phase: idx(d.phase) })) } }, "اتفتح المشروع 🎉", (id) => {
      onClose();
      router.push(`/projects/${id}`);
    });
  };

  const foot = (
    <>
      {step > 0 && <button className="b" onClick={() => setStep(step - 1)}>رجوع</button>}
      <span className="sp" />
      {step < 2 ? <button className="b k" onClick={next}>التالي ←</button> : null}
      {step === 2 && <button className="b y" disabled={busy} onClick={create}>{busy ? "بيتفتح…" : "✓ افتح المشروع"}</button>}
    </>
  );

  return (
    <Sheet title="مشروع جديد" onClose={onClose} foot={foot}>
      <div className="steps"><i className="on" /><i className={step >= 1 ? "on" : ""} /><i className={step >= 2 ? "on" : ""} /></div>
      <div className="sub">{["١ من ٣ — الأساسيات", "٢ من ٣ — الفريق والأدوار", "٣ من ٣ — الخطة (تقدر تسيبها وتكمّلها بعدين)"][step]}</div>

      {step === 0 && (
        <>
          <label className="f">اسم المشروع<input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثلاً: إطلاق فرع المعادي" /></label>
          <label className="f">الهدف — إيه اللي لازم يكون حصل لما المشروع يخلص؟<textarea value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="مثلاً: الفرع يفتح يوم ١ يناير بـ٨ موظفين متدربين وكل التجهيزات" /></label>
          <label className="f">القسم<input value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} list="pm-depts" placeholder="اختار أو اكتب" /></label>
          <datalist id="pm-depts">{["الموارد البشرية", "التسويق", "البرمجة", "التشغيل", "المصنع", "المشتريات", "الحسابات", "خدمة العملاء"].map((d) => <option key={d} value={d} />)}</datalist>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <label className="f" style={{ flex: 1 }}>يبدأ<input type="date" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></label>
            <label className="f" style={{ flex: 1 }}>آخر ميعاد<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
          </div>
          <div className="f" style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>اللون
            <div className="row">{COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setF({ ...f, color: c })} aria-label={c}
                style={{ width: 34, height: 34, borderRadius: "50%", background: c, border: f.color === c ? "3px solid var(--ink)" : "3px solid transparent", cursor: "pointer" }} />
            ))}</div>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <div className="box" style={{ marginBottom: 0 }}>
            <h3>الفريق <span className="sub">{team.length} {team.length === 1 ? "شخص" : "أشخاص"}</span></h3>
            {team.map((m) => (
              <div key={m.user} className="it" style={{ cursor: "default" }}>
                <Av name={pn(m.user)} />
                <div className="sp"><b>{pn(m.user)}</b>{m.user === me && <div className="sub">أنت — مدير المشروع</div>}</div>
                {m.user !== me && (
                  <>
                    <div className="seg">
                      {ROLES.map(([k, l]) => <button key={k} className={m.role === k ? "on" : ""} onClick={() => setMem(mem.map((x) => (x.user === m.user ? { ...x, role: k } : x)))}>{l}</button>)}
                    </div>
                    <button className="b ghost sm" onClick={() => toggle(m.user)} aria-label="شيل">✕</button>
                  </>
                )}
              </div>
            ))}
            <div className="sub" style={{ marginTop: 6 }}>{ROLES.map(([, l, d]) => `${l}: ${d}`).join(" — ")}</div>
          </div>
          <PeoplePicker people={people} picked={mem.map((m) => m.user)} onPick={toggle} exclude={[me]} />
        </>
      )}

      {step === 2 && (
        <>
          <div>
            <div className="sub" style={{ marginBottom: 6, fontWeight: 600 }}>المراحل</div>
            <div className="chips" style={{ flexWrap: "wrap" }}>
              {TEMPLATES.map(([l, ps]) => <button key={l} className={`chip${JSON.stringify(ps) === JSON.stringify(phases) ? " on" : ""}`} onClick={() => setPhases(ps)}>{l}</button>)}
            </div>
            {phases.length > 0 && (
              <div style={{ display: "grid", gap: 6 }}>
                {phases.map((p, i) => (
                  <div key={i} className="row" style={{ flexWrap: "nowrap" }}>
                    <span className="tag">{i + 1}</span>
                    <input value={p} onChange={(e) => setPhases(phases.map((x, j) => (j === i ? e.target.value : x)))} />
                    <button className="b ghost sm" onClick={() => setPhases(phases.filter((_, j) => j !== i))}>✕</button>
                  </div>
                ))}
                <button className="b sm" style={{ justifySelf: "start" }} onClick={() => setPhases([...phases, ""])}>＋ مرحلة</button>
              </div>
            )}
          </div>

          <div className="box" style={{ marginBottom: 0 }}>
            <h3>المخرجات — الحاجات اللي لازم تتسلّم</h3>
            {dls.map((d, i) => (
              <div key={i} className="it" style={{ cursor: "default" }}>
                <div className="sp"><b>{d.title}</b>
                  <div className="row" style={{ marginTop: 4 }}>
                    {d.assignee && <span className="tag">{pn(d.assignee)}</span>}
                    {d.due && <span className="tag">📅 {d.due.slice(8)}/{d.due.slice(5, 7)}</span>}
                    {d.phase !== "" && phases[Number(d.phase)] && <span className="tag">📍 {phases[Number(d.phase)]}</span>}
                    {d.priority !== "normal" && <span className={`tag ${PRIO[d.priority][1]}`}>{PRIO[d.priority][0]}</span>}
                  </div>
                </div>
                <button className="b ghost sm" onClick={() => setDls(dls.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="مثلاً: عقد الإيجار متوقّع" onKeyDown={(e) => e.key === "Enter" && addDl()} />
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <select value={draft.assignee} onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}>
                  <option value="">مين المسؤول؟</option>
                  {team.filter((m) => m.role !== "viewer").map((m) => <option key={m.user} value={m.user}>{pn(m.user)}</option>)}
                </select>
                <input type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} />
              </div>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                {phases.length > 0 && (
                  <select value={draft.phase} onChange={(e) => setDraft({ ...draft, phase: e.target.value })}>
                    <option value="">من غير مرحلة</option>
                    {phases.map((p, i) => p.trim() && <option key={i} value={i}>{p}</option>)}
                  </select>
                )}
                <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })}>
                  {Object.entries(PRIO).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <button className="b sm" style={{ justifySelf: "start" }} onClick={addDl}>＋ ضيف المخرج</button>
            </div>
          </div>
        </>
      )}
      <Toast />
    </Sheet>
  );
}
