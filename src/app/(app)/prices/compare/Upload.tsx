"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { importMarket, type MarketRow } from "./actions";

// أعمدة في ملف ياسمين مش ماركتات: بتتجاهل (أو بتتاخد كاسم/باركود/وحدة)
const SKIP = /^(الاجمالي|الإجمالي|اجمالي|سعر التكلف[هة]|التكلف[هة]|الرصيد|الكمي[هة]|م|#|كود|الكود)$/;
const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "").replace(/^\.+/, "")); return Number.isFinite(n) && n > 0 ? n : null; };

/** رفع ملف أسعار المنافسين: سطر لكل صنف (الباركود، الصنف، الوحدة) وعمود لكل ماركت */
export default function Upload() {
  const router = useRouter();
  const [day, setDay] = useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; err?: boolean; odd?: string[] } | null>(null);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null); setBusy(true);
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const ws = wb.Sheets[wb.SheetNames[0]];
      const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: true });
      const h = grid.findIndex((r) => r.some((c) => norm(c) === "الباركود") && r.some((c) => norm(c) === "الصنف"));
      if (h < 0) throw new Error("مش لاقي عمود «الباركود» وعمود «الصنف» في الملف");
      const head = grid[h].map(norm);
      const iB = head.indexOf("الباركود"), iN = head.indexOf("الصنف"), iU = head.findIndex((x) => /^الوحد[هة]$/.test(x));
      const stores = head.map((x, i) => ({ x, i })).filter(({ x, i }) => x && i !== iB && i !== iN && i !== iU && !SKIP.test(x));
      if (!stores.length) throw new Error("مش لاقي أعمدة ماركتات في الملف");
      const rows: MarketRow[] = []; const odd: string[] = [];
      for (const r of grid.slice(h + 1)) {
        const bv = r[iB]; const barcode = (typeof bv === "number" ? bv.toFixed(0) : norm(bv)).replace(/\s/g, ""), name = norm(r[iN]);
        if (!barcode || !name) continue;
        const vals = stores.map(({ x, i }) => ({ x, v: num(r[i]) }));
        const ok = vals.map((s) => s.v).filter((v): v is number => v != null).sort((a, b) => a - b);
        const med = ok.length ? ok[Math.floor(ok.length / 2)] : 0;
        const prices: Record<string, number> = {};
        for (const s of vals) {
          if (s.v == null) continue;
          // رقم شكله غلط (أكبر من ٤ أضعاف أو أقل من ربع باقي الأسعار) ما بيدخلش
          if (med && ok.length >= 3 && (s.v > med * 4 || s.v < med / 4)) { odd.push(`${name} — ${s.x}: ${s.v}`); continue; }
          prices[s.x] = s.v;
        }
        rows.push({ barcode, name, unit: iU >= 0 ? norm(r[iU]) : "", prices });
      }
      if (!rows.length) throw new Error("الملف مافيهوش أصناف");
      let last: { rows: number; new: number; prices: number; matched: number; total: number } | null = null; let done = 0, nNew = 0, nP = 0;
      for (let i = 0; i < rows.length; i += 300) {
        const res = await importMarket(rows.slice(i, i + 300), stores.map((s) => s.x), day);
        if ("error" in res) throw new Error(res.error);
        last = res.ok; done += res.ok.rows; nNew += res.ok.new; nP += res.ok.prices;
        setMsg({ t: `بيرفع… ${done} من ${rows.length}` });
      }
      setMsg({ t: `اترفع ${done} صنف و${nP} سعر من ${stores.length} ماركت بتاريخ ${day} (${nNew} صنف جديد على المقارنة). المطابق مع أصنافنا: ${last?.matched} من ${last?.total}.`, odd });
      router.refresh();
    } catch (e) { setMsg({ t: (e as Error).message, err: true }); }
    setBusy(false);
  };

  return (
    <div className="card" style={{ display: "grid", gap: 8 }}>
      <div className="row" style={{ alignItems: "end" }}>
        <label className="fld">تاريخ الأسعار<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label className="btn pri" style={{ cursor: busy ? "wait" : "pointer" }}>
          {busy ? "بيرفع…" : "⬆ ارفع ملف أسعار المنافسين"}
          <input type="file" accept=".xlsx,.xls,.csv" hidden disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      <div className="muted" style={{ fontSize: 12.5 }}>نفس شكل ملف المقارنة: عمود «الباركود» وعمود «الصنف» و«الوحده»، وعمود لكل ماركت (كارفور، فتح الله…). «الاجمالي» و«سعر التكلفه» و«الرصيد» بيتجاهلوا. لو رفعت نفس اليوم تاني الأسعار الجديدة بتغلب.</div>
      {msg && <div className={msg.err ? "badmsg" : "okmsg"}>{msg.t}</div>}
      {!!msg?.odd?.length && <details><summary className="muted" style={{ cursor: "pointer" }}>{msg.odd.length} سعر شكله غلط ما دخلش</summary><div style={{ fontSize: 12.5 }}>{msg.odd.map((o) => <div key={o}>{o}</div>)}</div></details>}
    </div>
  );
}
