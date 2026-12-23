"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** لشادي: مين يشوف مركز التقارير وأنهي فروع (مدير المبيعات = كذا فرع) */
export default function Scopes() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [people, setPeople] = useState<{ id: string; name: string; job: string | null }[]>([]);
  const [locs, setLocs] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    sb.from("profiles").select("id,name,job").eq("active", true).eq("is_test", false).order("name").then(({ data }) => setPeople((data ?? []) as typeof people));
    sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop", "branch"]).order("sort").then(({ data }) => setLocs((data ?? []) as typeof locs));
  }, [sb]);
  useEffect(() => { setSel([]); }, [who]);
  const save = async () => {
    const { error } = await sb.rpc("report_scope_set", { p_user: who, p_locs: sel });
    setMsg(error ? error.message : "✓ اتحفظ — لازم كمان يكون معاه صلاحية «مركز التقارير — فرعه بس» من صفحة الصلاحيات");
  };
  return (
    <details className="card">
      <summary><b>مين يشوف أنهي فروع (مدير المبيعات)</b></summary>
      <div className="muted" style={{ fontSize: 13, margin: "6px 0" }}>مدير الفرع بيشوف فرعه لوحده تلقائي. لمدير المبيعات اختار الفروع اللي يشوفها هنا.</div>
      <div className="row" style={{ gap: 8, alignItems: "center" }}>
        <select value={who} onChange={(e) => setWho(e.target.value)} style={{ width: 240 }}><option value="">اختار الموظف</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.job ? ` — ${p.job}` : ""}</option>)}</select>
        {who && locs.map((l) => <label key={l.id} className="row" style={{ gap: 4 }}><input type="checkbox" style={{ width: 16, height: 16 }} checked={sel.includes(l.id)} onChange={(e) => setSel(e.target.checked ? [...sel, l.id] : sel.filter((x) => x !== l.id))} />{l.name}</label>)}
        {who && <button className="btn pri" onClick={save}>احفظ</button>}
      </div>
      {msg && <div style={{ marginTop: 6, fontWeight: 700 }}>{msg}</div>}
    </details>
  );
}
