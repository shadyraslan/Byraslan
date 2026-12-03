"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { setFamilyImage } from "./actions";

/** صورة القسم في التطبيق — بتترفع زي ما هي من غير أي تعديل */
export default function FamImage({ id, image }: { id: number; image: string | null }) {
  const [url, setUrl] = useState(image);
  const [busy, setBusy] = useState(false);
  const up = async (f?: File) => {
    if (!f || !f.type.startsWith("image/")) return;
    setBusy(true);
    const sb = supabaseBrowser();
    const path = `fam-${id}-${Date.now()}.${(f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg"}`;
    const { error } = await sb.storage.from("items").upload(path, f, { contentType: f.type, upsert: true });
    if (!error) { const u = sb.storage.from("items").getPublicUrl(path).data.publicUrl; await setFamilyImage(id, u); setUrl(u); }
    setBusy(false);
  };
  return (
    <label title="صورة القسم في التطبيق" style={{ cursor: "pointer", display: "inline-grid", placeItems: "center", width: 46, height: 34, border: "1px dashed var(--line)", borderRadius: 8, overflow: "hidden", background: "#fff" }}>
      {busy ? "…" : url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : "🖼"}
      <input type="file" accept="image/*" hidden onChange={(e) => up(e.target.files?.[0])} />
    </label>
  );
}
