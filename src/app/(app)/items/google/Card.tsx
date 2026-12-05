"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { squareImage } from "@/lib/squareImage";
import { fetchImage, setManualPhoto, skipItem } from "./actions";

/** كارت صنف من غير صورة: «دوّر في جوجل» بيفتح صور جوجل في تاب جديد، والموظف يلزق الصورة (أو لينكها) هنا */
export default function Card({ id, name, fam }: { id: number; name: string; fam: string | null }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "skip">("idle");
  const [photo, setPhoto] = useState<string | null>(null);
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
    setPhoto(u); setState("done");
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

  if (state === "skip") return null;
  return (
    <div className="card" style={{ padding: 10, margin: 0, opacity: state === "done" ? 0.6 : 1 }}>
      <div style={{ aspectRatio: "1", background: "#fff", borderRadius: 8, display: "grid", placeItems: "center", border: photo ? "none" : "1px dashed var(--line)" }}>
        {photo ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span className="muted" style={{ fontSize: 12 }}>{state === "busy" ? "بيترفع…" : "مفيش صورة"}</span>}
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, minHeight: 36, marginTop: 6 }}>{name}</div>
      {fam && <div className="muted" style={{ fontSize: 11.5 }}>{fam}</div>}
      {state !== "done" && (
        <>
          <a className="btn sm" style={{ display: "block", textAlign: "center", margin: "6px 0" }} href={`https://www.google.com/search?tbm=isch&q=${q}`} target="_blank" rel="noreferrer">🔍 دوّر في جوجل</a>
          <input placeholder="الصق الصورة أو لينكها هنا" onPaste={onPaste} disabled={state === "busy"}
            onKeyDown={(e) => { if (e.key === "Enter") fromUrl((e.target as HTMLInputElement).value); }}
            style={{ width: "100%", fontSize: 12.5 }} />
          <button className="btn sm ghost" style={{ marginTop: 6, width: "100%" }} disabled={state === "busy"} onClick={async () => { await skipItem(id); setState("skip"); }}>مش لاقي صورة</button>
        </>
      )}
      {state === "done" && <div className="okmsg" style={{ fontSize: 12.5, marginTop: 6 }}>✓ اتحفظت</div>}
      {err && <div className="badmsg" style={{ fontSize: 12, marginTop: 4 }}>{err}</div>}
    </div>
  );
}
