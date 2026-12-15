"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { squareImage } from "@/lib/squareImage";
import { fetchImage, setManualPhoto, skipItem, clearPhoto } from "./actions";

/** كارت صنف من غير صورة: «دوّر في جوجل» بيفتح صور جوجل في تاب جديد، والموظف يلزق الصورة (أو لينكها) هنا */
export default function Card({ id, name, fam, cur, href, sub }: { id: number; name: string; fam: string | null; cur?: string | null; href?: string; sub?: string }) {
  const [saved, setSaved] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "skip">(cur ? "done" : "idle");
  const [photo, setPhoto] = useState<string | null>(cur ?? null);
  const [err, setErr] = useState<string | null>(null);
  const q = encodeURIComponent(name.replace(/\s+/g, " ").trim());

  const save = async (blob: Blob) => {
    const sq = await squareImage(blob);
    const path = `item-${id}-g${Date.now()}.jpg`;
    const sb = supabaseBrowser();
    const { error } = await sb.storage.from("items").upload(path, sq, { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error(error.message);
    const u = sb.storage.from("items").getPublicUrl(path).data.publicUrl;
    await setManualPhoto(id, u);
    setPhoto(u); setState("done"); setSaved(true);
  };

  const fromUrl = async (url: string) => {
    setState("busy"); setErr(null);
    const r = await fetchImage(url);
    if (r.error || !r.data) { setErr(r.error ?? "مقدرتش أجيب الصورة"); setState("idle"); return; }
    const bin = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    try { await save(new Blob([bin], { type: r.type })); } catch (e) { setErr((e as Error).message); setState("idle"); }
  };

  const onPaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const file = [...e.clipboardData.items].find((x) => x.type.startsWith("image/"))?.getAsFile();
    if (file) {
      e.preventDefault(); setState("busy"); setErr(null);
      try { await save(file); } catch (er) { setErr((er as Error).message); setState("idle"); }
      return;
    }
    const text = e.clipboardData.getData("text").trim();
    if (/^https?:\/\//.test(text)) { e.preventDefault(); await fromUrl(text); }
  };

  // من الموبايل: الصورة اللي اتنزلت من جوجل تترفع من المعرض/التنزيلات
  const fromFile = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) { setErr("هذا الملف ليس صورة"); return; }
    setState("busy"); setErr(null);
    try { await save(f); } catch (e) { setErr((e as Error).message); setState("idle"); }
  };
  // زرار «الصق»: لو نسخت الصورة نفسها (اضغط مطوّل ← نسخ الصورة)
  const pasteBtn = async () => {
    setErr(null);
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const t = it.types.find((x) => x.startsWith("image/"));
        if (t) { setState("busy"); await save(await it.getType(t)); return; }
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (/^https?:\/\//.test(text)) return fromUrl(text);
      setErr("لا توجد صورة منسوخة — اضغط مطوّلاً على الصورة في جوجل واختر «نسخ الصورة»، أو نزّلها وارفعها");
    } catch { setErr("الموبايل لا يسمح بالقراءة من النسخ — نزّل الصورة واضغط «ارفع الصورة»"); setState("idle"); }
  };

  if (state === "skip") return null;
  return (
    <div className="card" style={{ padding: 10, margin: 0 }}>
      <div style={{ aspectRatio: "1", background: "#fff", borderRadius: 8, display: "grid", placeItems: "center", border: photo ? "none" : "1px dashed var(--line)" }}>
        {photo ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span className="muted" style={{ fontSize: 12 }}>{state === "busy" ? "جارٍ الرفع…" : "لا توجد صورة"}</span>}
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, minHeight: 36, marginTop: 6 }}>{href ? <a href={href} style={{ color: "inherit" }}>{name}</a> : name}</div>
      {sub && <div className="muted num" style={{ fontSize: 11.5 }}>{sub}</div>}
      {fam && <div className="muted" style={{ fontSize: 11.5 }}>{fam}</div>}
      {state !== "done" && (
        <>
          <button className="btn sm" style={{ width: "100%", margin: "6px 0" }} onClick={() => window.open(`https://www.google.com/search?tbm=isch&q=${q}`, "_blank", "noopener")}>🔍 دوّر في جوجل (صفحة جديدة)</button>
          <label className="btn sm" style={{ display: "block", textAlign: "center", cursor: "pointer", marginBottom: 6 }}>
            📷 ارفع الصورة التي نزّلتها
            <input type="file" accept="image/*" hidden disabled={state === "busy"} onChange={(e) => fromFile(e.target.files?.[0])} />
          </label>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm ghost" style={{ flex: "0 0 auto" }} disabled={state === "busy"} onClick={pasteBtn}>📋 الصق</button>
            <input placeholder="أو الصق لينك الصورة" onPaste={onPaste} disabled={state === "busy"}
              onKeyDown={(e) => { if (e.key === "Enter") fromUrl((e.target as HTMLInputElement).value); }}
              style={{ flex: 1, minWidth: 0, fontSize: 12.5 }} />
          </div>
          <button className="btn sm ghost" style={{ marginTop: 6, width: "100%" }} disabled={state === "busy"} onClick={async () => { await skipItem(id); setState("skip"); }}>لم أجد صورة</button>
        </>
      )}
      {state === "done" && (
        <div className="row" style={{ gap: 6, marginTop: 6, alignItems: "center" }}>
          {saved ? <span className="okmsg" style={{ fontSize: 12.5, flex: 1 }}>✓ تم الحفظ</span> : <span style={{ flex: 1 }} />}
          <button className="btn sm ghost" onClick={() => setState("idle")}>غيّر الصورة</button>
          <button className="btn sm ghost" onClick={async () => { if (!confirm("تمسح صورة «" + name + "»؟ يمكنك إضافة غيرها من جوجل مباشرة.")) return; await clearPhoto(id); setPhoto(null); setSaved(false); setState("idle"); }}>امسحها</button>
        </div>
      )}
      {err && <div className="badmsg" style={{ fontSize: 12, marginTop: 4 }}>{err}</div>}
    </div>
  );
}
