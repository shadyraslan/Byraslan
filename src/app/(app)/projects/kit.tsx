"use client";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { pm } from "./api";
import { supabaseBrowser } from "@/lib/supabase/client";

export type Person = { id: string; name: string; job: string | null };
export const COLORS = ["#f5c800", "#f97316", "#e11d48", "#a855f7", "#2563eb", "#0891b2", "#16a34a", "#64748b"];
export const PRIO: Record<string, [string, string]> = { urgent: ["عاجل جدًا", "bad"], high: ["مهم", "warn"], normal: ["عادي", ""], low: ["بعدين", ""] };
export const STATUS: Record<string, [string, string, string]> = {
  todo: ["لم يتم بعد", "", "#94a3b8"], doing: ["شغال فيه", "blue", "#3b82f6"], submitted: ["في انتظار المراجعة", "warn", "#d97706"],
  returned: ["رجع للتعديل", "bad", "#e11d48"], accepted: ["تم القبول", "good", "#16a34a"],
};
export const ROLES: [string, string, string][] = [["manager", "مدير", "يوزّع ويقبل"], ["member", "عضو", "يشتغل ويسلّم"], ["viewer", "متابع", "عرض فقط"]];
export const todayStr = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
export const dd = (d: string | null | undefined) => {
  if (!d) return "";
  const t = todayStr();
  if (d === t) return "اليوم";
  const diff = Math.round((Date.parse(d) - Date.parse(t)) / 864e5);
  if (diff === 1) return "غداً";
  if (diff === -1) return "أمس";
  return `${d.slice(8, 10)}/${d.slice(5, 7)}`;
};
export const isLate = (d: string | null | undefined) => !!d && d < todayStr();
export const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const ago = (iso: string | null | undefined) => {
  if (!iso) return "ولا حركة";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `من ${Math.max(m, 1)} د`;
  if (m < 1440) return `من ${Math.round(m / 60)} س`;
  return `من ${Math.round(m / 1440)} يوم`;
};

const HUES = ["#fcd34d", "#fdba74", "#fda4af", "#d8b4fe", "#93c5fd", "#67e8f9", "#86efac", "#cbd5e1"];
export function Av({ name, size = 30 }: { name: string; size?: number }) {
  const parts = (name || "؟").trim().split(/\s+/);
  const ini = (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <span className="av" title={name} style={{ width: size, height: size, background: HUES[h % HUES.length], fontSize: size * 0.4 }}>{ini}</span>;
}

/** شيت من تحت (موبايل) أو درج من الجنب (كمبيوتر) */
export function Sheet({ title, onClose, children, foot }: { title: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return (
    <div className="pm-sh" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="in">
        <div className="grab" />
        <div className="sh-hd"><b>{title}</b><button className="b ghost sm" onClick={onClose} aria-label="اقفل">✕</button></div>
        <div className="sh-bd">{children}</div>
        {foot && <div className="sh-ft">{foot}</div>}
      </div>
    </div>
  );
}

/** نفّذ حركة → رسالة صغيرة → حدّث الصفحة */
export function useAct() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.err ? 4500 : 2200);
    return () => clearTimeout(id);
  }, [toast]);
  const act = (fn: string, args: Record<string, unknown>, ok?: string, after?: (data: unknown) => void) =>
    new Promise<boolean>((res) => {
      start(async () => {
        const r = await pm(fn, args);
        if (r.err) { setToast({ t: r.err, err: true }); res(false); return; }
        if (ok) setToast({ t: ok });
        after?.(r.data);
        router.refresh();
        res(true);
      });
    });
  const Toast = () => (toast ? <div className={`toast${toast.err ? " err" : ""}`}>{toast.t}</div> : null);
  return { act, busy, Toast, say: (t: string, err = false) => setToast({ t, err }) };
}

/** اختيار ناس بالبحث */
export function PeoplePicker({ people, picked, onPick, exclude = [] }: { people: Person[]; picked: string[]; onPick: (id: string) => void; exclude?: string[] }) {
  const [q, setQ] = useState("");
  const L = people.filter((p) => !exclude.includes(p.id) && (!q || p.name.includes(q) || (p.job ?? "").includes(q))).slice(0, 60);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <input placeholder="🔍 دوّر بالاسم أو الوظيفة" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="people">
        {L.map((p) => (
          <div key={p.id} className={`person${picked.includes(p.id) ? " on" : ""}`} onClick={() => onPick(p.id)}>
            <Av name={p.name} /><div className="sp"><b>{p.name}</b><div className="sub">{p.job ?? ""}</div></div>
            <span style={{ fontSize: 20 }}>{picked.includes(p.id) ? "✓" : "＋"}</span>
          </div>
        ))}
        {!L.length && <div className="sub">لا يوجد أحد بهذا الاسم.</div>}
      </div>
    </div>
  );
}

/** رفع ملفات للمشروع — بيرجّع المسارات */
export function safeName(name: string, max = 80) {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).replace(/[^A-Za-z0-9]/g, "").slice(0, 8) : "";
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^[_-]+|[_-]+$/g, "");
  const b = /[A-Za-z0-9]/.test(base) ? base : "file";
  return (b.slice(0, max - ext.length - 1) + (ext ? "." + ext : "")).toLowerCase();
}

export function Attach({ project, files, setFiles }: { project: number; files: string[]; setFiles: (f: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const up = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true); setErr("");
    const got: string[] = [];
    for (const f of Array.from(list)) {
      if (f.size > 25 * 1024 * 1024) { setErr(`${f.name}: أكبر من ٢٥ ميجا`); continue; }
      // التخزين بيرفض أي حرف مش إنجليزي في اسم الملف — بنسيب الإنجليزي والأرقام والامتداد بس
      const clean = safeName(f.name, 80);
      const path = `${project}/${Date.now()}-${clean}`;
      const { error } = await supabaseBrowser().storage.from("projects").upload(path, f, { contentType: f.type || undefined });
      if (error) setErr(error.message); else got.push(path);
    }
    setFiles([...files, ...got]);
    setBusy(false);
  };
  return (
    <div className="row">
      <label className="b sm" style={{ cursor: "pointer" }}>{busy ? "جارٍ الرفع…" : "📎 ملفات أو صور"}<input type="file" multiple hidden onChange={(e) => up(e.target.files)} /></label>
      {files.map((f) => <span key={f} className="tag">{f.split("/").pop()!.replace(/^\d+-/, "")} <a onClick={() => setFiles(files.filter((x) => x !== f))} style={{ cursor: "pointer" }}>✕</a></span>)}
      {err && <span style={{ color: "var(--bad)", fontSize: 13 }}>{err}</span>}
    </div>
  );
}

export function FileChip({ path }: { path: string }) {
  const img = /\.(png|jpe?g|webp|gif|heic)$/i.test(path);
  return (
    <a className="tag" style={{ cursor: "pointer" }} onClick={async () => {
      const { data } = await supabaseBrowser().storage.from("projects").createSignedUrl(path, 3600);
      if (data?.signedUrl) window.open(data.signedUrl, "_blank");
    }}>{img ? "🖼" : "📄"} {path.split("/").pop()!.replace(/^\d+-/, "")}</a>
  );
}
