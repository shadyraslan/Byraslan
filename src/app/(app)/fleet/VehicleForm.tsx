"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** إضافة عربية أو تعديل المختارة (الاسم لازم يطابق اسمها في الرحلات) */
export default function VehicleForm({ v }: { v: { id: number; name: string; plate: string | null; oil_every: number } | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"new" | "edit" | null>(null);
  const [f, setF] = useState({ name: "", plate: "", oil: "10000" });
  const [msg, setMsg] = useState("");
  const open = (m: "new" | "edit") => { setMode(m); setMsg(""); setF(m === "edit" && v ? { name: v.name, plate: v.plate ?? "", oil: String(v.oil_every) } : { name: "", plate: "", oil: "10000" }); };
  const save = async (active = true) => {
    const { error } = await supabaseBrowser().rpc("vehicle_save", { p_id: mode === "edit" ? v?.id : null, p_name: f.name, p_plate: f.plate, p_oil_every: Number(f.oil) || 10000, p_active: active });
    if (error) return setMsg(error.message.replace(/^.*?ERROR:\s*/, ""));
    setMode(null); router.refresh();
  };
  if (!mode) return <div className="row" style={{ gap: 8, marginBottom: 12 }}><button className="btn" onClick={() => open("new")}>＋ عربية</button>{v && <button className="btn" onClick={() => open("edit")}>✏️ تعديل {v.name}</button>}</div>;
  return (
    <div className="card" style={{ display: "grid", gap: 8, maxWidth: 520 }}>
      <h2>{mode === "new" ? "عربية جديدة" : `تعديل ${v?.name}`}</h2>
      <label className="fld">الاسم (نفس اسمها في الرحلات)<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="fld">النمرة<input value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value })} /></label>
      <label className="fld">يتغيّر الزيت كل (كم)<input value={f.oil} onChange={(e) => setF({ ...f, oil: e.target.value })} inputMode="numeric" dir="ltr" /></label>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn pri" onClick={() => save(true)}>حفظ</button>
        {mode === "edit" && <button className="btn" onClick={() => confirm("إيقاف العربية؟ ستختفي من القوائم ويبقى سجلها") && save(false)}>إيقاف العربية</button>}
        <button className="btn" onClick={() => setMode(null)}>رجوع</button>
      </div>
      {msg && <div className="badmsg">{msg}</div>}
    </div>
  );
}
