"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

const base = (p: string) => p.split("/").pop()!.replace(/^\d+-/, "");

/** رفع ملفات للمشروع (صور، PDF، إكسل، …) — بيحط المسارات في حقل مخفي اسمه files (سطر لكل ملف) */
export function Upload({ project, label = "📎 ارفع ملفات" }: { project: number; label?: string }) {
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const up = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true); setErr(null);
    const got: string[] = [];
    for (const f of Array.from(list)) {
      if (f.size > 25 * 1024 * 1024) { setErr(`${f.name}: أكبر من ٢٥ ميجا`); continue; }
      const clean = f.name.replace(/[^\w.\-؀-ۿ]+/g, "_").slice(-80);
      const path = `${project}/${Date.now()}-${clean}`;
      const { error } = await supabaseBrowser().storage.from("projects").upload(path, f, { contentType: f.type || undefined });
      if (error) setErr(error.message); else got.push(path);
    }
    setFiles((x) => [...x, ...got]);
    setBusy(false);
  };
  return (
    <span className="row" style={{ gap: 6, alignItems: "center" }}>
      <textarea name="files" value={files.join("\n")} readOnly hidden />
      <label className="btn" style={{ cursor: "pointer", display: "inline-grid", placeItems: "center" }}>
        {busy ? "بيترفع…" : label}
        <input type="file" multiple hidden onChange={(e) => up(e.target.files)} />
      </label>
      {files.map((f) => (
        <span key={f} className="pill">
          {base(f)} <button type="button" onClick={() => setFiles((x) => x.filter((y) => y !== f))} style={{ border: 0, background: "none", cursor: "pointer" }}>✕</button>
        </span>
      ))}
      {err && <span style={{ color: "var(--bad)" }}>{err}</span>}
    </span>
  );
}

/** فتح ملف من ملفات المشروع (لينك مؤقت) */
export function FileLink({ path }: { path: string }) {
  const img = /\.(png|jpe?g|webp|gif|heic)$/i.test(path);
  return (
    <button type="button" className="pill" style={{ cursor: "pointer" }}
      onClick={async () => {
        const { data } = await supabaseBrowser().storage.from("projects").createSignedUrl(path, 3600);
        if (data?.signedUrl) window.open(data.signedUrl, "_blank");
      }}>
      {img ? "🖼" : "📄"} {base(path)}
    </button>
  );
}
