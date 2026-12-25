"use client";
import { barcodeSvg } from "@/lib/barcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SettleBox from "@/components/SettleBox";
import CompBox from "@/components/CompBox";
import LostDemand from "@/components/LostDemand";
import ScanInput from "@/components/ScanInput";
import ReturnBox, { type Ret } from "@/components/ReturnBox";
import { supabaseBrowser } from "@/lib/supabase/client";
import * as kv from "@/lib/idb";
import OrdersPanel, { useOrders } from "./Orders";
import { ShiftReportView, useShiftReport } from "@/components/ShiftReport";

/* ===== الكاشير (تطبيق بيتثبّت على كمبيوتر الفرع) =====
   قرار شادي: من غير نت البيع بيقف خالص. كل فاتورة بتتسجّل في السيستم الأول، وبعدها بس بتتطبع.
   المسح بيسأل السيستم على طول (pos_lookup)، وملصق الميزان بيتقري من نسخة الفرع اللي بتتحدّث كل دقيقة. */

type Item = { id: number; name: string; unit: string; sold_by: string; arm: string; kind: string; fams?: number[]; plu: string | null; price: number };
type Promo = { id: number; name: string; kind: string; value: number; max_off: number | null; auto: boolean; code: string | null; min_order: number; families: number[] | null; stackable: boolean; ends_at: string | null; bundle?: { item_id: number; qty: number }[] | null };
type Snap = { loc: string; name: string; at: string; refresh_min?: number; can_discount: boolean; can_orders?: boolean; scale: { prefix: string; plu_digits: number; weight_digits: number; decimals: number } | null; items: Item[]; barcodes: { code: string; item_id: number }[]; boxes: { sn: number; item_id: number; weight: number; exp?: string | null }[]; warn_days?: number; can_waste?: boolean; promos?: Promo[]; unknown_item?: number | null; can_unknown?: boolean; can_credit?: boolean; can_return?: boolean; can_void?: boolean; can_due?: boolean; can_settle?: boolean; can_gift?: boolean; can_comp?: boolean; pay_accounts?: { id: number; kind: string; name: string; number: string | null }[]; receipt?: Record<string, string> | null };
type Line = { item_id: number; name: string; unit: string; box_sn: number | null; qty: number; unit_price: number; unknown_code?: string; gift?: boolean; list_price?: number ; save?: number };
type Sale = { client_id: string; shift: string; at: string; local_no: string; lines: Line[]; discount: number; cash: number; card: number; offline: boolean; promo_code?: string | null; credit?: number; credit_customer?: number | null; credit_name?: string | null; points_code?: string | null; points?: number; points_off?: number; points_earn?: number; pay_detail?: { m: string; acc?: number | null; amount: number; ref: string | null }[]; approval?: string | null; promo_names?: string[]; staff_discount?: number; delivery_fee?: number; delivery_addr?: string | null; cust_name?: string | null; cust_phone?: string | null };
type Done = Sale & { no?: number; conflicts?: string[]; total: number; change: number; voided?: string; bal_name?: string; bal_use?: number; bal_due?: number; bal_over?: number };
type Shift = { client_id: string; loc: string; loc_name: string; opening_cash: number; opened_at: string; server_id?: number; closing?: { counted: number; closed_at: string } };
type Me = { id: string; name: string; home: string | null };
type Flags = { voids: number; discounts: number; discount_sum: number; returns: number; returns_sum: number; nosale: number; approvals: number; bad_pins: number; drawer: { kind: string; amount: number; reason: string; approved: boolean }[] };

// ملصق الميزان: البادئة + كود الصنف + الوزن، وبعدها رقم تحقق أو من غيره (بعض الموازين بتطبع 12 رقم)
// البادئة ممكن فيها «?» = أي رقم (مهمَل) — مثلاً «?» + ٦ كود + ٥ وزن + رقم تحقق = ١٣ رقم
const isScale = (v: string, sc: { prefix: string; plu_digits: number; weight_digits: number }) => {
  const n = sc.prefix.length + sc.plu_digits + sc.weight_digits;
  return /^\d+$/.test(v) && (v.length === n || v.length === n + 1) && [...sc.prefix].every((c, i) => c === "?" || c === v[i]);
};
const f2 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (n: number) => Math.round(n * 100) / 100;
const hhmm = (s?: string) => (s ? new Date(s).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : "—");
const uuid = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)));
const totalOf = (s: Sale) => r2(Math.max(r2(s.lines.reduce((a, l) => a + r2(l.qty * l.unit_price), 0) - s.discount), 0) + (s.delivery_fee ?? 0));

export default function Cashier() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [online, setOnline] = useState(true);
  const [me, setMe] = useState<Me | null>(null);
  const [locs, setLocs] = useState<{ id: string; name: string }[]>([]);
  const [shift, setShift] = useState<Shift | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [outbox, setOutbox] = useState<Sale[]>([]);
  const [done, setDone] = useState<Done[]>([]);
  const [booted, setBooted] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncErr, setSyncErr] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [disc, setDisc] = useState("");
  const [pcode, setPcode] = useState("");
  const [unk, setUnk] = useState<{ code: string; price: string } | null>(null);
  const addUnk = () => {
    const p = Number(unk?.price.replace(",", "."));
    if (!unk || !(p > 0) || !snap?.unknown_item) return bad("اكتب السعر");
    setLines((L) => [...L, { item_id: snap.unknown_item!, name: `صنف غير معروف ${unk.code}`, unit: "قطعة", box_sn: null, qty: 1, unit_price: p, unknown_code: unk.code }]);
    setMsg({ ok: true, t: `✓ ${unk.code} بسعر ${p} — ستتم مراجعته وربطه بصنف` }); setUnk(null);
  };
  const [cash, setCash] = useState("");
  // تبديل: قيمة المرتجع بتتحط في الكاش بدل ما تتدفع للعميل
  const [exch, setExch] = useState<{ no: number; amount: number } | null>(null);
  const [card, setCard] = useState("");
  // توصيل على الفاتورة (اختياري) — الرسوم بيكتبها الكاشير
  const [dlvOn, setDlvOn] = useState(false); const [dlv, setDlv] = useState(""); const [dlvAddr, setDlvAddr] = useState("");
  // حسابات إنستاباي والمحافظ (من الإعدادات، كل واحد باسمه) — برقم المرجع، وبتتجمع مع الكارت في «إلكتروني»
  const [acc, setAcc] = useState<Record<number, { a: string; r: string }>>({});
  // على حساب موظف (بيتخصم من مرتبه)
  const [stPhone, setStPhone] = useState("");
  const [stAmt, setStAmt] = useState("");
  const [stInfo, setStInfo] = useState<{ id: string; name: string; available: number; discount_pct: number } | null>(null);
  const [stErr, setStErr] = useState<string | null>(null);
  const findStaff = async () => {
    setStInfo(null); setStErr(null);
    if (stPhone.replace(/\D/g, "").length < 10) return;
    const { data, error } = await sb.rpc("staff_credit_check", { p_phone: stPhone });
    if (error) return setStErr(errText(error));
    setStInfo(data as { id: string; name: string; available: number; discount_pct: number });
  };
  // آجل لعميل جملة/شركة
  type CrInfo = { customer_id: number; name: string | null; company: string | null; available: number; balance: number; overdue: number; blocked: string | null };
  // رصيد العميل: يستخدم رصيده / الباقي يتساب رصيد / فاضل عليه
  const [bPhone, setBPhone] = useState("");
  const [bInfo, setBInfo] = useState<{ id: number; name: string; balance: number } | null>(null);
  const [bNew, setBNew] = useState<string | null>(null);
  const [bUse, setBUse] = useState(false);
  const [bKeep, setBKeep] = useState(false);
  const [bDue, setBDue] = useState(false);
  const [bErr, setBErr] = useState<string | null>(null);
  const findBal = async () => {
    setBErr(null); setBNew(null);
    if (!bPhone.trim()) return setBInfo(null);
    const { data, error } = await sb.rpc("pos_customer", { p_phone: bPhone });
    if (error) return setBErr(errText(error));
    const d = data as { found: boolean; id?: number; name?: string; balance?: number };
    if (!d.found) { setBInfo(null); setBNew(""); return; }
    setBInfo({ id: Number(d.id), name: String(d.name ?? ""), balance: Number(d.balance ?? 0) });
  };
  const addBalCust = async () => {
    const { data, error } = await sb.rpc("pos_customer_add", { p_phone: bPhone, p_name: bNew ?? "" });
    if (error) return setBErr(errText(error));
    setBInfo({ id: Number(data), name: bNew || "عميل الفرع", balance: 0 }); setBNew(null);
  };
  const [crPhone, setCrPhone] = useState("");
  const [crAmt, setCrAmt] = useState("");
  const [crInfo, setCrInfo] = useState<CrInfo | null>(null);
  const [crErr, setCrErr] = useState<string | null>(null);
  const findCredit = async () => {
    setCrInfo(null); setCrErr(null);
    if (crPhone.replace(/\D/g, "").length < 10) return;
    const { data, error } = await sb.rpc("credit_check", { p_phone: crPhone });
    if (error) return setCrErr(errText(error));
    setCrInfo(data as CrInfo);
  };
  // نقاط العميل: بكود 6 أرقام من "نقاطي" في التطبيق (من غير تطبيق مفيش نقاط)
  type PtInfo = { name: string; phone_tail: string; tier: string; balance: number; point_value: number; min_redeem: number; max_pct: number; earn_per: number; vip_mult: number; can_redeem: boolean; no_points: boolean };
  const [ptCode, setPtCode] = useState("");
  const [ptInfo, setPtInfo] = useState<PtInfo | null>(null);
  const [ptErr, setPtErr] = useState<string | null>(null);
  const [ptUse, setPtUse] = useState(false);
  const checkPts = async (code = ptCode) => {
    setPtInfo(null); setPtErr(null); setPtUse(false);
    if (code.replace(/\D/g, "").length !== 6) return;
    const { data, error } = await sb.rpc("pos_points_check", { p_code: code.replace(/\D/g, "") });
    if (error) return setPtErr(errText(error));
    setPtInfo(data as PtInfo);
  };
  const [rec, setRec] = useState<Done | null>(null);
  const [view, setView] = useState<"sell" | "orders" | "list" | "return" | "close" | "expiry">("sell");
  // تقرير الوردية من السيستم: بيتحدّث كل ما تفتح «تقرير الوردية» أو «اقفل الوردية»
  const [repTick, setRepTick] = useState(0);
  useEffect(() => { if (view === "close" || view === "list") setRepTick((x) => x + 1); }, [view, done.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const rep = useShiftReport(sb, shift?.server_id, shift?.client_id, repTick);
  // الوردية بتبدأ وتخلص في نفس اليوم: وردية اتفتحت يوم قبل كده لازم تتقفل قبل أي بيع
  const cday = (t: string | number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const oldDay = !!shift && cday(shift.opened_at) !== cday(Date.now());
  useEffect(() => { if (oldDay && (view === "sell" || view === "orders" || view === "return")) setView("close"); }, [oldDay, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rets, setRets] = useState<Ret[]>([]);
  // إلغاء فاتورة (Void) في نفس الوردية
  const [voidOf, setVoidOf] = useState<string | null>(null);
  const [voidWhy, setVoidWhy] = useState("");
  const [voidMsg, setVoidMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const doVoid = async (d: Done) => {
    if (!shift || !d.no) return;
    const { data, error } = await sb.rpc("pos_void", { p_no: d.no, p_reason: voidWhy, p_shift_client: shift.client_id });
    if (error) return setVoidMsg({ ok: false, t: errText(error) });
    setRets((x) => [...x, data as Ret]);
    const nd = done.map((x) => (x.client_id === d.client_id ? { ...x, voided: voidWhy } : x));
    setDone(nd); await kv.set("done", nd);
    setVoidOf(null); setVoidWhy("");
    setVoidMsg({ ok: true, t: `تم إلغاء الفاتورة #${d.no} — ${f2(Number((data as Ret).refund_cash))} ج أُخرجت من الدرج، وعادت الأصناف للمخزون` });
  };
  // تبويب الصلاحية: فاضل كام يوم (زي تقرير المخزن)
  const [expDays, setExpDays] = useState<number | null>(null);
  // كاش الطيارين اللي اتسلّم في الوردية دي (بيدخل الدرج)
  const [riderIn, setRiderIn] = useState(0);
  // تسويات العملاء الكاش في الوردية (استلام + / رد − / تعويض كاش)
  const [custTick, setCustTick] = useState(0);
  const [custCash, setCustCash] = useState<{ cash: number; rows: { kind: string; amount: number; cash: number; note: string | null; customers: { name: string; phone: string } | null }[] }>({ cash: 0, rows: [] });
  const [retKey, setRetKey] = useState(0);
  const [counted, setCounted] = useState("");
  const [openLoc, setOpenLoc] = useState("");
  const [openCash, setOpenCash] = useState("0");
  const [install, setInstall] = useState<(Event & { prompt: () => void }) | null>(null);
  const busy = useRef(false);

  // ---------- تشغيل ----------
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    const bip = (e: Event) => { e.preventDefault(); setInstall(e as Event & { prompt: () => void }); };
    window.addEventListener("beforeinstallprompt", bip);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/cashier-sw.js", { scope: "/cashier" }).catch(() => {});
    (async () => {
      const [m, l, sh, ob, dn] = await Promise.all([kv.get<Me>("me"), kv.get<{ id: string; name: string }[]>("locs"), kv.get<Shift>("shift"), kv.get<Sale[]>("outbox"), kv.get<Done[]>("done")]);
      if (m) setMe(m); if (l) setLocs(l); if (sh) setShift(sh); setOutbox(ob ?? []); setDone(dn ?? []);
      if (sh) { const s = await kv.get<Snap>("snap:" + sh.loc); if (s) setSnap(s); }
      if (navigator.onLine) {
        try {
          const { data: u } = await sb.auth.getUser();
          if (u.user) {
            const [{ data: p }, { data: L }] = await Promise.all([
              sb.from("profiles").select("id,name,home_loc,must_change").eq("id", u.user.id).single(),
              sb.from("locations").select("id,name").eq("active", true).in("type", ["dark", "shop"]).order("sort"),
            ]);
            if (p?.must_change) { location.href = "/change-password"; return; }
            if (p) { const mm = { id: p.id as string, name: p.name as string, home: (p.home_loc as string) ?? null }; setMe(mm); kv.set("me", mm); }
            if (L) { setLocs(L as { id: string; name: string }[]); kv.set("locs", L); }
          }
        } catch {}
      }
      setBooted(true);
    })();
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("beforeinstallprompt", bip); };
  }, [sb]);

  useEffect(() => { if (!openLoc && (me?.home || locs[0])) setOpenLoc(me?.home ?? locs[0].id); }, [me, locs, openLoc]);

  // ---------- نسخة الفرع ----------
  const refreshMin = useRef(1);
  const snapBusy = useRef(false);
  const refreshSnap = useCallback(async (loc: string, retry = 1): Promise<void> => {
    if (!navigator.onLine || snapBusy.current) return;
    snapBusy.current = true;
    sb.rpc("pos_ping", { p_loc: loc }).then(() => {}, () => {});
    const { data, error } = await sb.rpc("pos_snapshot", { p_loc: loc });
    snapBusy.current = false;
    // لو السيرفر اتأخر مرة: نجرب تاني بعد ٣ ثواني (من غير ما نبعت طلبين في نفس الوقت)
    if (error || !data) { if (retry > 0) setTimeout(() => refreshSnap(loc, retry - 1), 3000); return; }
    const s = data as Snap;
    s.items = s.items.map((i) => ({ ...i, price: Number(i.price) }));
    s.boxes = s.boxes.map((b) => ({ ...b, weight: Number(b.weight) }));
    refreshMin.current = Math.max(Number(s.refresh_min) || 1, 0.25);
    setSnap(s); await kv.set("snap:" + loc, s);
  }, [sb]);
  // التحديث كل كام دقيقة = إعداد من السيستم (pos.refresh_minutes)، ولحظة ما النت يرجع
  const loc = shift?.loc;
  useEffect(() => {
    if (!loc) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => { await refreshSnap(loc); t = setTimeout(loop, refreshMin.current * 60 * 1000); };
    loop();
    const on = () => refreshSnap(loc);
    window.addEventListener("online", on);
    return () => { clearTimeout(t); window.removeEventListener("online", on); };
  }, [loc, refreshSnap]);

  // ---------- طلبات الأونلاين ----------
  const ord = useOrders(sb, shift?.loc, !!snap?.can_orders, online);

  // ---------- الرفع ----------
  const sync = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    const sh = await kv.get<Shift>("shift");
    const ob = (await kv.get<Sale[]>("outbox")) ?? [];
    if (!sh) return;
    busy.current = true; setSyncing(true);
    try {
      const batch = ob.slice(0, 50);
      const shPayload = [{ client_id: sh.client_id, opening_cash: sh.opening_cash, opened_at: sh.opened_at, ...(sh.closing && batch.length === ob.length ? { counted: sh.closing.counted, closed_at: sh.closing.closed_at } : {}) }];
      const { data, error } = await sb.rpc("pos_sync", { p_loc: sh.loc, p_shifts: shPayload, p_sales: batch.map(({ lines, ...s }) => ({ ...s, lines: lines.map(({ item_id, box_sn, qty, unit_price, unknown_code, gift, list_price }) => ({ item_id, box_sn, qty, unit_price, unknown_code, gift, list_price })) })) });
      if (error) throw new Error(error.message);
      const r = data as { shifts: { client_id: string; id: number }[]; sales: { client_id: string; no: number; conflicts?: string[] }[] };
      const ok = new Map(r.sales.map((x) => [x.client_id, x]));
      const rest = ob.filter((s) => !ok.has(s.client_id));
      await kv.set("outbox", rest); setOutbox(rest);
      const dn = ((await kv.get<Done[]>("done")) ?? []).map((d) => (ok.has(d.client_id) ? { ...d, no: ok.get(d.client_id)!.no, conflicts: ok.get(d.client_id)!.conflicts ?? [] } : d));
      await kv.set("done", dn); setDone(dn);
      const ns: Shift = { ...sh, server_id: r.shifts[0]?.id };
      if (sh.closing && !rest.length) { await kv.del("shift"); await kv.set("done", []); setShift(null); setDone([]); setView("sell"); }
      else { await kv.set("shift", ns); setShift(ns); }
      setSyncErr(null);
      if (rest.length) setTimeout(() => { busy.current = false; sync(); }, 300);
    } catch (e) {
      setSyncErr(String((e as Error).message ?? e).replace(/^.*?ERROR:\s*/, ""));
    } finally { busy.current = false; setSyncing(false); }
  }, [sb]);
  useEffect(() => { if (online) sync(); const t = setInterval(sync, 20000); return () => clearInterval(t); }, [online, sync]);

  const OFF = "الإنترنت مقطوع — البيع متوقف حتى عودة الإنترنت";
  const [working, setWorking] = useState(false);
  const errText = (e: { message?: string } | null) => (e?.message ?? "حصلت مشكلة").replace(/^.*?ERROR:\s*/, "");

  // ---------- فتح الوردية (لازم نت) ----------
  const [openErr, setOpenErr] = useState<string | null>(null);
  // وردية مفتوحة لنفس الكاشير على جهاز تاني (أو اتنسيت مفتوحة)
  const [stale, setStale] = useState<Shift | null>(null);
  const findOpen = async (): Promise<Shift | null> => {
    if (!me) return null;
    const { data } = await sb.from("shifts").select("id,client_id,location_id,opening_cash,opened_at").eq("cashier", me.id).eq("status", "open").order("opened_at", { ascending: false }).limit(1).maybeSingle();
    if (!data) return null;
    return { client_id: data.client_id, loc: data.location_id, loc_name: locs.find((l) => l.id === data.location_id)?.name ?? data.location_id, opening_cash: Number(data.opening_cash) || 0, opened_at: data.opened_at, server_id: data.id };
  };
  useEffect(() => { if (booted && me && !shift && online) findOpen().then(setStale); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [booted, me?.id, shift, online, locs.length]);
  const resumeShift = async (sh: Shift) => {
    await kv.set("shift", sh); await kv.set("done", []); setShift(sh); setDone([]); setOpenErr(null); setStale(null);
    await refreshSnap(sh.loc);
  };
  const openShift = async () => {
    const loc = openLoc || me?.home || locs[0]?.id;
    if (!loc) return;
    if (!navigator.onLine) return setOpenErr(OFF);
    const old = await findOpen();
    if (old) { setStale(old); return setOpenErr(null); }
    const sh: Shift = { client_id: uuid(), loc, loc_name: locs.find((l) => l.id === loc)?.name ?? loc, opening_cash: Number(openCash) || 0, opened_at: new Date().toISOString() };
    setWorking(true);
    const { data, error } = await sb.rpc("pos_sync", { p_loc: loc, p_shifts: [{ client_id: sh.client_id, opening_cash: sh.opening_cash, opened_at: sh.opened_at }], p_sales: [] });
    setWorking(false);
    if (error) {
      if (/one_open_shift/.test(error.message ?? "")) { const o = await findOpen(); if (o) { setStale(o); return setOpenErr(null); } }
      return setOpenErr(errText(error));
    }
    sh.server_id = (data as { shifts: { id: number }[] }).shifts[0]?.id;
    await kv.set("shift", sh); await kv.set("done", []); setShift(sh); setDone([]); setOpenErr(null);
    await refreshSnap(loc);
  };

  // ---------- البحث في نسخة الفرع ----------
  const soldLocal = useMemo(() => new Set([...outbox, ...done].flatMap((s) => s.lines.map((l) => l.box_sn).filter((x): x is number => !!x))), [outbox, done]);
  const bad = (t: string) => { setMsg({ ok: false, t }); try { navigator.vibrate?.(200); } catch {} };
  const lookup = (raw: string): Line | string => {
    if (!snap) return "لا توجد نسخة من أصناف الفرع على الجهاز بعد — اتصل بالإنترنت مرة";
    const code = raw.trim();
    const v = code.toUpperCase();
    const item = (id: number) => snap.items.find((i) => i.id === id);
    const sc = snap.scale;
    if (sc && isScale(v, sc) && !snap.barcodes.some((b) => b.code === code)) {
      const plu = v.substr(sc.prefix.length, sc.plu_digits);
      const w = Number(v.substr(sc.prefix.length + sc.plu_digits, sc.weight_digits)) / 10 ** sc.decimals;
      const it = snap.items.find((i) => (i.plu ?? "").padStart(sc.plu_digits, "0") === plu);
      if (!it) return `كود الميزان ${plu} غير مسجّل أو ليس له سعر في الفرع`;
      // الميزان ممكن يطبع السعر بدل الوزن: الوزن = السعر ÷ سعر الكيلو
      const qty = (sc as { type?: string }).type === "price" ? Math.round((w / it.price) * 1000) / 1000 : w;
      return { item_id: it.id, name: it.name, unit: it.unit, box_sn: null, qty, unit_price: it.price };
    }
    const bc = snap.barcodes.find((b) => b.code === code);
    if (!bc && /^R?\d{3,9}(\|.*)?$/.test(v)) {
      const sn = Number((v.split("|")[0].match(/\d+/) ?? ["0"])[0]);
      if (soldLocal.has(sn) || lines.some((l) => l.box_sn === sn)) return `العلبة #${sn} تم بيعها من قبل`;
      const b = snap.boxes.find((x) => x.sn === sn);
      if (!b) return `العلبة #${sn} ليست في مخزون الفرع (حسب آخر تحديث ${hhmm(snap.at)})`;
      // صلاحيتها خلصت: ممنوع تتباع
      if (b.exp && new Date(b.exp).getTime() < Date.now()) return `⛔ صلاحية العلبة #${sn} منتهية — لا تُباع، ضعها جانباً وبلّغ المسؤول`;
      const it = item(b.item_id);
      if (!it) return `لا يوجد سعر لصنف العلبة #${sn} في الفرع`;
      return { item_id: it.id, name: it.name, unit: it.unit, box_sn: sn, qty: it.sold_by === "piece" || it.unit === "قطعة" ? 1 : b.weight, unit_price: it.price };
    }
    if (!bc) return "هذا الكود غير مسجّل";
    const it = item(bc.item_id);
    if (!it) return "لا يوجد سعر لهذا الصنف في الفرع";
    if (it.arm === "rostos" && it.kind === "product") return `${it.name} يُباع بالعلبة — امسح QR العلبة`;
    return { item_id: it.id, name: it.name, unit: it.unit, box_sn: null, qty: 1, unit_price: it.price };
  };
  const onScan = async (code: string) => {
    if (shift?.closing) return bad("جارٍ إغلاق الوردية — لا يوجد بيع");
    if (!navigator.onLine) return bad(OFF);
    if (!shift) return;
    let l: Line | string;
    const sc = snap?.scale;
    if (sc && isScale(code.trim(), sc)) l = lookup(code); // ملصق الميزان
    else {
      const { data, error } = await sb.rpc("pos_lookup", { p_loc: shift.loc, p_code: code });
      const r = (Array.isArray(data) ? data[0] : data) as { item_id: number; item_name: string; unit: string; box_sn: number | null; qty: number; unit_price: number } | undefined;
      if (!error && !r && snap?.unknown_item && /^\d{6,14}$/.test(code.trim())) {
        // باركود مش معروف: يتباع بسعر يدوي (بصلاحية) ويتسجّل عشان يتربط بصنف بعدين
        if (!snap.can_unknown) return bad(`الباركود ${code} غير مسجّل — نادِ المدير أو ضعه جانباً`);
        setUnk({ code: code.trim(), price: "" }); return;
      }
      if (error || !r) l = error ? errText(error) : "هذا الكود غير مسجّل";
      else if (r.box_sn && lines.some((x) => x.box_sn === r.box_sn)) l = `العلبة #${r.box_sn} موجودة في الفاتورة من قبل`;
      else l = { item_id: r.item_id, name: r.item_name, unit: r.unit, box_sn: r.box_sn, qty: Number(r.qty), unit_price: Number(r.unit_price) };
    }
    if (typeof l === "string") return bad(l);
    const line = l;
    setLines((L) => {
      if (!line.box_sn && Number.isInteger(line.qty)) {
        const i = L.findIndex((x) => !x.box_sn && x.item_id === line.item_id && Number.isInteger(x.qty));
        if (i >= 0) return L.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x));
      }
      return [...L, line];
    });
    setMsg({ ok: true, t: `✓ ${line.name}${line.box_sn ? ` #${line.box_sn}` : ""} — ${line.qty} ${line.unit} × ${f2(line.unit_price)}` });
  };

  // ---------- الفواتير المعلّقة + الأزرار السريعة ----------
  type Held = { id: string; lines: Line[]; disc: string; pcode: string; bPhone: string; label: string; at: string };
  const [held, setHeld] = useState<Held[]>([]);
  useEffect(() => { kv.get<Held[]>("held").then((h) => setHeld(h ?? [])); }, []);
  const saveHeld = (h: Held[]) => { setHeld(h); kv.set("held", h); };
  const clearSale = () => { setLines([]); setDisc(""); setPcode(""); setBPhone(""); setBInfo(null); setBUse(false); setBKeep(false); setBDue(false); setBNew(null); setMsg(null); };
  const hold = () => {
    if (!lines.length) return;
    saveHeld([...held, { id: uuid(), lines, disc, pcode, bPhone, label: bInfo?.name ?? "", at: new Date().toISOString() }]);
    clearSale(); setMsg({ ok: true, t: "تم تعليق الفاتورة — يمكنك الرجوع إليها من الأعلى" });
  };
  const resume = (i: number) => {
    const h = held[i]; if (!h) return;
    const rest = held.filter((_, j) => j !== i);
    if (lines.length) rest.push({ id: uuid(), lines, disc, pcode, bPhone, label: bInfo?.name ?? "", at: new Date().toISOString() });
    saveHeld(rest); setLines(h.lines); setDisc(h.disc); setPcode(h.pcode); setBPhone(h.bPhone); setBInfo(null); setMsg(null);
  };
  const [payOpen, setPayOpen] = useState(false);
  const [kq, setKq] = useState("");
  const [kfam, setKfam] = useState<string | null>(null);
  const [freq, setFreq] = useState<Record<number, number>>({});
  useEffect(() => { if (shift?.loc) kv.get<Record<number, number>>("freq:" + shift.loc).then((f) => setFreq(f ?? {})); }, [shift?.loc]);
  const isKg = (it: Item) => it.sold_by === "weight" || it.unit === "كجم";
  // نفس قايمة التطبيق والموقع: الأقسام بترتيبها وصورها، وجوّا كل قسم المنتجات بصورها (السعر من سعر الفرع في الكاشير)
  type Cat = { item_id: number; name: string; family: string | null; photo: string | null; icon: string | null; also?: [string, string | null][] | null };
  const [cat, setCat] = useState<{ menu: Cat[]; order: { name: string; sort: number }[]; images: Record<string, string> } | null>(null);
  useEffect(() => {
    const loc = shift?.loc; if (!loc) return;
    let live = true;
    kv.get<typeof cat>("cat:" + loc).then((c) => { if (live && c) setCat((x) => x ?? c); });
    if (!navigator.onLine) return;
    // بعد نسخة الأسعار بشوية (طلبين كبار مع بعض كانوا بيقعوا)، ولو وقع نجرّب تاني لحد ٣ مرات
    const load = (tries: number) => Promise.all([sb.rpc("app_catalog_rows", { p_loc: loc }), sb.rpc("app_config")]).then(([m, c]) => {
      const pk = m.data as { k: string[]; pp: string; r: unknown[][] } | null;
      if (!live) return;
      if (!pk) { if (tries > 0) setTimeout(() => live && load(tries - 1), 6000); return; }
      const menu = (pk.r ?? []).map((row) => { const o: Record<string, unknown> = {}; pk.k.forEach((k, i) => { o[k] = row[i]; }); const ph = o.photo as string | null; return { ...(o as Cat), photo: ph && ph.startsWith("~") ? pk.pp + ph.slice(1) : ph }; });
      const cfg = (c.data ?? {}) as { fam_order?: { name: string; sort: number }[]; fam_images?: Record<string, string> };
      const v = { menu, order: cfg.fam_order ?? [], images: cfg.fam_images ?? {} };
      setCat(v); kv.set("cat:" + loc, v);
    });
    const t = setTimeout(() => load(3), 2500);
    return () => { live = false; clearTimeout(t); };
  }, [shift?.loc]); // eslint-disable-line react-hooks/exhaustive-deps
  const itemById = useMemo(() => new Map((snap?.items ?? []).map((it) => [it.id, it])), [snap]);
  const photoOf = useMemo(() => new Map((cat?.menu ?? []).map((m) => [m.item_id, m.photo])), [cat]);
  const fams = useMemo(() => {
    const m = new Map<string, { n: number; photo: string | null }>();
    for (const it of cat?.menu ?? []) for (const f of [it.family ?? "أصناف", ...(it.also ?? []).map((a) => a[0])]) {
      if (!itemById.has(it.item_id)) continue;
      const x = m.get(f) ?? { n: 0, photo: null }; x.n++; if (!x.photo && it.photo) x.photo = it.photo; m.set(f, x);
    }
    const order = new Map((cat?.order ?? []).map((x) => [x.name, x.sort]));
    return [...m.entries()].map(([f, x]) => ({ f, n: x.n, img: cat?.images?.[f] ?? x.photo })).sort((a, b) => (order.get(a.f) ?? 500) - (order.get(b.f) ?? 500));
  }, [cat, itemById]);
  const keyItems = useMemo(() => {
    const ok = (it: Item | undefined): it is Item => !!it && it.price > 0 && it.id !== snap?.unknown_item;
    const q = kq.trim();
    if (q) return (snap?.items ?? []).filter((it) => ok(it) && it.name.includes(q)).slice(0, 60);
    if (kfam === "__top") return (snap?.items ?? []).filter((it) => ok(it) && freq[it.id]).sort((a, b) => (freq[b.id] ?? 0) - (freq[a.id] ?? 0)).slice(0, 30);
    if (kfam) return (cat?.menu ?? []).filter((m) => (m.family ?? "أصناف") === kfam || (m.also ?? []).some((a) => a[0] === kfam)).map((m) => itemById.get(m.item_id)).filter(ok);
    return [];
  }, [snap, kq, kfam, freq, cat, itemById]);
  const addLine = (line: Line) => {
    setLines((L) => {
      if (!line.box_sn && Number.isInteger(line.qty)) {
        const i = L.findIndex((x) => !x.box_sn && x.item_id === line.item_id && Number.isInteger(x.qty) && !x.gift);
        if (i >= 0) return L.map((x, j) => (j === i ? { ...x, qty: x.qty + line.qty } : x));
      }
      return [...L, line];
    });
    setMsg({ ok: true, t: `✓ ${line.name} — ${line.qty} ${line.unit} × ${f2(line.unit_price)}` });
  };
  const [wAsk, setWAsk] = useState<{ it: Item; w: string } | null>(null);
  const tapItem = (it: Item) => {
    if (!navigator.onLine) return bad(OFF);
    if (it.arm === "rostos" && it.kind === "product") return bad(`«${it.name}» يُباع بمسح QR العلبة`);
    if (isKg(it)) return setWAsk({ it, w: "" });
    addLine({ item_id: it.id, name: it.name, unit: it.unit, box_sn: null, qty: 1, unit_price: it.price });
  };
  const addKg = () => {
    const w = Number(wAsk?.w.replace(",", "."));
    if (!wAsk || !(w > 0)) return;
    addLine({ item_id: wAsk.it.id, name: wAsk.it.name, unit: "كجم", box_sn: null, qty: Math.round(w * 1000) / 1000, unit_price: wAsk.it.price });
    setWAsk(null);
  };
  const custRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (view !== "sell") return;
      if (e.key === "F2") { e.preventDefault(); if (lines.length) setPayOpen(true); }
      else if (e.key === "F4") { e.preventDefault(); hold(); }
      else if (e.key === "F8") { e.preventDefault(); custRef.current?.focus(); }
      else if (e.key === "Escape") { setPayOpen(false); setWAsk(null); setDrw(null); setPinBox(null); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }); 

  // ---------- شاشة العميل (نافذة تانية) ----------
  const dispVals = useRef({ sub: 0, saved: 0, total: 0 });
  const dispSub = () => dispVals.current.sub, dispSaved = () => dispVals.current.saved, dispTotal = () => dispVals.current.total;
  const dispRef = useRef<BroadcastChannel | null>(null);
  const [lastPaid, setLastPaid] = useState<{ total: number; change: number } | null>(null);
  useEffect(() => { try { dispRef.current = new BroadcastChannel("pos-display"); } catch {} return () => dispRef.current?.close(); }, []);
  useEffect(() => {
    if (lines.length) setLastPaid(null);
    dispRef.current?.postMessage({ loc: shift?.loc_name ?? "", lines: lines.map((l) => ({ name: l.name, qty: l.qty, unit: l.unit, total: r2(l.qty * l.unit_price), gift: l.gift })), sub: dispSub(), saved: dispSaved(), total: dispTotal(), customer: bInfo?.name ?? null, done: lines.length ? null : lastPaid });
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- الدرج + موافقة المدير ----------
  const [drw, setDrw] = useState<{ kind: "in" | "out" | "nosale"; amount: string; reason: string; pin: string } | null>(null);
  const [drwErr, setDrwErr] = useState<string | null>(null);
  const [drawerNet, setDrawerNet] = useState(0);
  const [drawerTick, setDrawerTick] = useState(0);
  const [canApprove, setCanApprove] = useState(false);
  const [pinBox, setPinBox] = useState<{ pin: string; pin2: string; msg: string | null } | null>(null);
  useEffect(() => { if (online && me) sb.rpc("has_perm", { p: "pos.approve" }).then(({ data }) => setCanApprove(!!data)); }, [online, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sid = shift?.server_id; if (!sid || !online) return;
    sb.from("drawer_moves").select("kind,amount").eq("shift_id", sid).then(({ data }) => setDrawerNet(r2((data ?? []).reduce((a, x) => a + (x.kind === "in" ? Number(x.amount) : x.kind === "out" ? -Number(x.amount) : 0), 0))));
  }, [shift?.server_id, online, drawerTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const approve = async (pin: string, kind: "discount" | "drawer", note: string): Promise<string | null> => {
    const { data, error } = await sb.rpc("pos_approve", { p_pin: pin, p_kind: kind, p_note: note });
    if (error) throw new Error(errText(error));
    const r = data as { ok: boolean; token?: string; name?: string };
    if (!r.ok) throw new Error("الرقم السري غلط");
    return r.token ?? null;
  };
  const saveDrawer = async () => {
    if (!drw || !shift) return;
    setDrwErr(null); setWorking(true);
    try {
      let token: string | null = null;
      if (drw.kind === "out" && drw.pin) token = await approve(drw.pin, "drawer", `صرف ${drw.amount}: ${drw.reason}`);
      const { error } = await sb.rpc("pos_drawer", { p_shift_client: shift.client_id, p_kind: drw.kind, p_amount: Number(drw.amount.replace(",", ".")) || 0, p_reason: drw.reason, p_token: token });
      if (error) throw new Error(errText(error));
      setMsg({ ok: true, t: drw.kind === "in" ? `تم تسجيل إيداع ${drw.amount} ج في الدرج` : drw.kind === "out" ? `تم تسجيل صرف ${drw.amount} ج من الدرج` : "تم تسجيل فتح الدرج" });
      setDrw(null); setDrawerTick((x) => x + 1);
    } catch (e) { setDrwErr((e as Error).message); } finally { setWorking(false); }
  };
  const savePin = async () => {
    if (!pinBox) return;
    if (pinBox.pin !== pinBox.pin2) return setPinBox({ ...pinBox, msg: "الرقمان غير متطابقين" });
    const { error } = await sb.rpc("set_pos_pin", { p_pin: pinBox.pin });
    if (error) return setPinBox({ ...pinBox, msg: errText(error) });
    setPinBox(null); setMsg({ ok: true, t: "تم حفظ رقمك السري للموافقة" });
  };
  // خصم بموافقة المدير (للكاشير اللي ماعندوش صلاحية الخصم)
  const [discPin, setDiscPin] = useState("");
  const [discTok, setDiscTok] = useState<{ token: string; by: string } | null>(null);
  const [discErr, setDiscErr] = useState<string | null>(null);
  const approveDisc = async () => {
    setDiscErr(null);
    try {
      const { data, error } = await sb.rpc("pos_approve", { p_pin: discPin, p_kind: "discount", p_note: `خصم ${disc} ج` });
      if (error) throw new Error(errText(error));
      const r = data as { ok: boolean; token?: string; name?: string };
      if (!r.ok) throw new Error("الرقم السري غلط");
      setDiscTok({ token: r.token!, by: r.name ?? "" }); setDiscPin("");
    } catch (e) { setDiscErr((e as Error).message); }
  };
  // عدّ الدرج بالفئات
  const DEN = [200, 100, 50, 20, 10, 5, 1, 0.5];
  const [den, setDen] = useState<Record<string, string>>({});
  const denSum = r2(DEN.reduce((a, v) => a + (Number(den[String(v)]) || 0) * v, 0));

  // ورق الكاشير ٨٠ مم: طول الصفحة = طول الفاتورة نفسها (عشان تطلع صفحة واحدة مش متقطّعة)
  const printReceipt = () => {
    const el = document.querySelector(".rc2") as HTMLElement | null; const st = document.getElementById("rc-page");
    if (el && st) {
      const prev = el.style.cssText; el.style.cssText += ";display:block;position:absolute;visibility:hidden;width:76mm";
      const mm = Math.ceil((el.scrollHeight * 25.4) / 96) + 8; el.style.cssText = prev;
      st.textContent = `@page{size:80mm ${Math.max(mm, 60)}mm;margin:0}`;
    }
    window.print();
  };

  // ---------- الدفع ----------
  const sub = lines.reduce((a, l) => a + r2(l.qty * l.unit_price), 0);
  const stDisc = stInfo ? r2(sub * (Number(stInfo.discount_pct) || 0) / 100) : 0;
  // العروض: نفس قاعدة السيرفر — الأكبر بس، والمتعلّم "بيتجمع" بيتضاف عليه
  const promo = (() => {
    const code = pcode.trim().toUpperCase();
    // كل عرض: قيمته + الأصناف اللي عليها (بالوزن) — عشان نوزّع التوفير على كل صنف في الفاتورة
    type Hit = { amt: number; on: { i: number; w: number }[] };
    let best: Hit | null = null; let bestN = ""; const stackHits: Hit[] = []; const names: string[] = []; let codeOk = false;
    const lt = (i: number) => r2(lines[i].qty * lines[i].unit_price);
    for (const p of snap?.promos ?? []) {
      if (!p.auto && (!code || p.code !== code)) continue;
      if (p.ends_at && new Date(p.ends_at).getTime() < Date.now()) continue;
      if (sub < Number(p.min_order)) continue;
      let hit: Hit | null = null;
      if (p.kind === "bundle") {
        // باقة: كام باقة كاملة × (سعر أصنافها - سعر الباقة)
        const B = p.bundle ?? []; if (!B.length) continue;
        const q = (id: number) => lines.filter((l) => l.item_id === id).reduce((a, l) => a + l.qty, 0);
        const pr = (id: number) => Math.max(0, ...lines.filter((l) => l.item_id === id).map((l) => l.unit_price));
        const sets = Math.min(...B.map((b) => Math.floor(q(b.item_id) / Number(b.qty))));
        if (!(sets >= 1)) continue;
        let amt = Math.max(r2(sets * (B.reduce((a, b) => a + Number(b.qty) * pr(b.item_id), 0) - Number(p.value))), 0);
        if (p.max_off != null) amt = Math.min(amt, Number(p.max_off));
        if (amt <= 0) continue;
        hit = { amt, on: lines.map((l, i) => ({ i, w: B.some((b) => b.item_id === l.item_id) ? lt(i) : 0 })) };
      } else {
        const inFam = (i: number) => { const it = snap?.items.find((x) => x.id === lines[i].item_id); return (it?.fams ?? []).some((f) => p.families!.includes(f)); };
        const on = lines.map((_, i) => ({ i, w: !p.families?.length || inFam(i) ? lt(i) : 0 }));
        const base = on.reduce((a, x) => a + x.w, 0);
        if (base <= 0) continue;
        let amt = p.kind === "pct" ? r2(base * Number(p.value) / 100) : Math.min(Number(p.value), base);
        if (p.max_off != null) amt = Math.min(amt, Number(p.max_off));
        hit = { amt, on };
      }
      if (p.stackable) { stackHits.push(hit); names.push(p.name); if (!p.auto) codeOk = true; }
      else if (!best || hit.amt > best.amt) { best = hit; bestN = p.name; codeOk = !p.auto || codeOk; }
    }
    if (bestN) names.push(bestN);
    const hits = [...stackHits, ...(best ? [best] : [])];
    const amt = Math.min(r2(hits.reduce((a, h) => a + h.amt, 0)), sub);
    const per = lines.map(() => 0);
    for (const h of hits) { const W = h.on.reduce((a, x) => a + x.w, 0); if (W > 0) for (const x of h.on) per[x.i] += (h.amt * x.w) / W; }
    return { amt, names, codeOk, per: per.map((x) => r2(x)) };
  })();
  const d = Math.min((Number(disc) || 0) + stDisc + promo.amt, sub);
  const dlvFee = dlvOn ? Math.max(Number(dlv.replace(",", ".")) || 0, 0) : 0;
  const total = r2(Math.max(r2(sub - d), 0) + dlvFee);
  dispVals.current = { sub, saved: d, total };
  const accs = snap?.pay_accounts ?? [];
  const elec = r2((Number(card) || 0) + accs.reduce((a, x) => a + (Number(acc[x.id]?.a) || 0), 0));
  const payDetail = [...(Number(card) > 0 ? [{ m: "card", acc: null as number | null, amount: Number(card), ref: null as string | null }] : []),
    ...accs.filter((x) => Number(acc[x.id]?.a) > 0).map((x) => ({ m: x.kind, acc: x.id, amount: Number(acc[x.id].a), ref: acc[x.id].r.trim() || null }))];
  const st = stInfo ? Number(stAmt) || 0 : 0;
  const ptMax = ptInfo && ptUse && ptInfo.can_redeem ? Math.min(ptInfo.balance, Math.floor((total * ptInfo.max_pct / 100) / (Number(ptInfo.point_value) || 1))) : 0;
  const ptOff = r2(ptMax * (Number(ptInfo?.point_value) || 0));
  const ptEarn = ptInfo && !ptInfo.no_points && !crInfo ? Math.floor(Math.max(total - ptOff, 0) / (Number(ptInfo.earn_per) || 10) * (ptInfo.tier === "vip" ? Number(ptInfo.vip_mult) || 1 : 1)) : 0;
  const cr = crInfo ? (crAmt === "" ? Math.max(total - elec - st - ptOff - (Number(cash) || 0), 0) : Number(crAmt) || 0) : 0;
  const bUseAmt = bInfo && bUse && bInfo.balance > 0 ? Math.min(bInfo.balance, Math.max(r2(total - elec - st - cr - ptOff), 0)) : 0;
  const paid0 = (Number(cash) || 0) + elec + st + cr + ptOff + bUseAmt;
  const bDueAmt = bInfo && bDue && cash !== "" && paid0 < total ? r2(total - paid0) : 0;
  const bOverAmt = bInfo && bKeep && paid0 > total ? r2(paid0 - total) : 0;
  const paid = paid0 + bDueAmt - bOverAmt;
  const pay = async () => {
    if (!shift || !lines.length) return bad("الفاتورة فاضية");
    if (!navigator.onLine) return bad(OFF);
    const k = elec;
    const noRef = accs.find((x) => Number(acc[x.id]?.a) > 0 && (acc[x.id]?.r ?? "").trim().length < 4);
    if (noRef) return bad(`اكتب رقم العملية (المرجع) لـ «${noRef.name}»`);
    if (stAmt && !stInfo) return bad("دوّر على الموظف برقم موبايله الأول");
    if (st > total - k) return bad("المبلغ على حساب الموظف أكبر من الباقي من الفاتورة");
    if (stInfo && st > stInfo.available) return bad(`المتاح للموظف ${f2(stInfo.available)} ج فقط`);
    if (crPhone && !crInfo) return bad("دوّر على عميل الآجل برقمه الأول");
    if (crInfo?.blocked) return bad(`لا يمكن البيع آجل: ${crInfo.blocked}`);
    if (crInfo && cr > crInfo.available) return bad(`المتاح آجل للعميل ${f2(crInfo.available)} ج فقط`);
    if (cr + st > total - k) return bad("الآجل أكبر من الباقي من الفاتورة");
    if (ptCode && !ptInfo) return bad("تأكد من كود النقاط أولاً");
    if ((bUse || bKeep || bDue) && !bInfo) return bad("دوّر على العميل برقم موبايله الأول (رصيد العميل)");
    const c = cash ? Number(cash) || 0 : Math.max(total - k - st - cr - ptOff - bUseAmt, 0);
    if (c + k + st + cr + ptOff + bUseAmt + bDueAmt < total) return bad(`المدفوع أقل من الإجمالي (${f2(total)} ج) — إذا كان العميل سيكمل لاحقاً علّم «متبقٍ عليه»`);
    if (k > total) return bad("الدفع الإلكتروني أكتر من الإجمالي");
    const s: Sale = { client_id: uuid(), shift: shift.client_id, at: new Date().toISOString(), local_no: "", lines: lines.map((l, i) => (promo.per[i] > 0 ? { ...l, save: promo.per[i] } : l)), promo_names: promo.names, discount: r2(d - Math.min(stDisc, d)), staff_discount: r2(Math.min(stDisc, d)), cash: c, card: k, offline: false, promo_code: pcode.trim().toUpperCase() || null, credit: cr, credit_customer: crInfo?.customer_id ?? null, credit_name: crInfo ? crInfo.company ?? crInfo.name : null, points_code: ptInfo ? ptCode.replace(/\D/g, "") : null, points: ptMax, points_off: ptOff, points_earn: ptEarn, pay_detail: payDetail, approval: discTok?.token ?? null, delivery_fee: dlvFee, delivery_addr: dlvOn ? dlvAddr.trim() || null : null, cust_name: bInfo?.name ?? null, cust_phone: bPhone.trim() || null };
    setWorking(true);
    const { data, error } = await sb.rpc("pos_sync", { p_loc: shift.loc, p_shifts: [{ client_id: shift.client_id, opening_cash: shift.opening_cash, opened_at: shift.opened_at }],
      p_sales: [{ ...s, staff: st, staff_id: stInfo?.id ?? null, bal_cust: bInfo?.id ?? null, bal_use: bUseAmt, bal_due: bDueAmt, bal_over: bOverAmt, lines: lines.map(({ item_id, box_sn, qty, unit_price, unknown_code, gift, list_price }) => ({ item_id, box_sn, qty, unit_price, unknown_code, gift, list_price })) }] });
    setWorking(false);
    if (error) return bad(`لم تُسجَّل الفاتورة: ${errText(error)}`);
    const r = (data as { sales: { no: number; conflicts?: string[] }[] }).sales[0];
    const dn: Done = { ...s, no: r?.no, conflicts: r?.conflicts ?? [], total: totalOf(s), change: r2(Math.max(c + k + st + cr + ptOff + bUseAmt + bDueAmt - bOverAmt - totalOf(s), 0)), bal_name: bInfo?.name, bal_use: bUseAmt, bal_due: bDueAmt, bal_over: bOverAmt };
    const all = [dn, ...((await kv.get<Done[]>("done")) ?? [])].slice(0, 300); await kv.set("done", all); setDone(all);
    if (shift.loc) { const f = { ...freq }; for (const l of lines) if (!l.box_sn) f[l.item_id] = (f[l.item_id] ?? 0) + 1; setFreq(f); kv.set("freq:" + shift.loc, f); }
    setPayOpen(false); setLastPaid({ total: dn.total, change: dn.change });
    setRec(dn); setLines([]); setDisc(""); setPcode(""); setCash(""); setExch(null); setCard(""); setDlvOn(false); setDlv(""); setDlvAddr(""); setDiscTok(null); setDiscPin(""); setAcc({}); setStPhone(""); setStAmt(""); setStInfo(null); setCrPhone(""); setCrAmt(""); setCrInfo(null); setPtCode(""); setPtInfo(null); setPtUse(false); setMsg(null); setBPhone(""); setBInfo(null); setBUse(false); setBKeep(false); setBDue(false); setBNew(null);
    setTimeout(printReceipt, 80);
  };

  useEffect(() => {
    const sid = shift?.server_id; if (!sid || !online) return;
    const f = () => {
      sb.from("rider_cash").select("amount").eq("shift_id", sid).then(({ data }) => setRiderIn(r2((data ?? []).reduce((a, x) => a + Number(x.amount), 0))));
      sb.from("cust_balance").select("kind,amount,cash,note,customers(name,phone)").eq("shift_id", sid).order("at").then(({ data }) => {
        const rows = (data ?? []) as unknown as { kind: string; amount: number; cash: number; note: string | null; customers: { name: string; phone: string } | null }[];
        setCustCash({ cash: r2(rows.reduce((a, x) => a + Number(x.cash), 0)), rows });
      });
    };
    f(); const t = setInterval(f, 30000); return () => clearInterval(t);
  }, [shift?.server_id, online, view, custTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- قفل الوردية ----------
  const retCash = rets.reduce((a, r) => a + Number(r.refund_cash), 0);
  // الصلاحية في الفرع: اللي خلص أو هيخلص خلال أيام التنبيه (من آخر تحديث للعلب)
  const expList = (snap?.boxes ?? []).filter((b) => b.exp && new Date(b.exp).getTime() < Date.now() + (expDays ?? snap?.warn_days ?? 1) * 864e5).sort((a, b) => String(a.exp).localeCompare(String(b.exp)));
  const expGone = expList.filter((b) => new Date(String(b.exp)).getTime() < Date.now()).length;
  const expN = expList.length;
  const expected = shift ? r2(shift.opening_cash + done.reduce((a, s) => a + s.cash - s.change, 0) - retCash + riderIn + custCash.cash + drawerNet) : 0;
  const [closeErr, setCloseErr] = useState<string | null>(null);
  const closeShift = async () => {
    if (!shift) return;
    if (!navigator.onLine) return setCloseErr(OFF);
    // من غير عدّ الدرج: اللي اتحصّل كاش في الوردية بيتسجّل عهدة على الكاشير
    const sh = { ...shift, closing: { counted: denSum > 0 ? denSum : expected, closed_at: new Date().toISOString() } };
    setWorking(true);
    const { error } = await sb.rpc("pos_sync", { p_loc: sh.loc, p_shifts: [{ client_id: sh.client_id, opening_cash: sh.opening_cash, opened_at: sh.opened_at, counted: sh.closing.counted, closed_at: sh.closing.closed_at }], p_sales: [] });
    setWorking(false);
    if (error) return setCloseErr(errText(error));
    const diff = r2(sh.closing.counted - expected);
    setCloseErr(null); setCounted("");
    await kv.del("shift"); await kv.set("done", []); setShift(null); setDone([]); setView("sell");
    void diff;
    setDen({});
    setMsg({ ok: true, t: `تم إغلاق الوردية — معك ${f2(r2(expected - sh.opening_cash))} ج كاش أُضيفت لعهدتك${denSum > 0 && Math.abs(denSum - expected) > 0.009 ? ` · ${denSum > expected ? "زيادة" : "عجز"} ${f2(Math.abs(denSum - expected))} ج في العدّ` : ""}` });
  };

  // ---------- الشاشات ----------
  const bar = (
    <div className="noprint" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: "#0d0d0d", color: "#fff", padding: "10px 16px" }}>
      <img src="/logo.png" alt="" style={{ height: 26 }} />
      <b style={{ color: "#f5c800" }}>الكاشير</b>
      {me && <span style={{ fontWeight: 700 }}>👤 {me.name}</span>}
      {shift && <span style={{ background: "#f5c800", color: "#0d0d0d", borderRadius: 99, padding: "2px 12px", fontWeight: 800 }}>فرع {shift.loc_name} · وردية من {new Date(shift.opened_at).toDateString() === new Date().toDateString() ? hhmm(shift.opened_at) : new Date(shift.opened_at).toLocaleString("ar-EG", { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" })}</span>}
      <span style={{ marginInlineStart: "auto", padding: "3px 12px", borderRadius: 99, fontWeight: 700, fontSize: 13, background: online ? "#16a34a" : "#dc2626" }}>{online ? "متصل" : "النت قاطع — البيع واقف"}</span>
      {!!outbox.length && <span style={{ fontSize: 13, color: "#f5c800" }}>{syncing ? "جارٍ الرفع…" : `${outbox.length} فاتورة قديمة في انتظار الرفع`}</span>}
      {snap && <span style={{ fontSize: 12, color: "#888" }}>الأسعار والعلب: {hhmm(snap.at)}</span>}
      {install && <button className="btn" style={{ height: 32 }} onClick={() => { install.prompt(); setInstall(null); }}>ثبّت على الجهاز</button>}
    </div>
  );

  if (!booted) return <div style={{ padding: 30 }}>جارٍ التحميل…</div>;
  if (!me) return (<>{bar}<div className="card" style={{ margin: 20 }}><b>محتاج تدخل بحسابك مرة وانت متصل بالنت.</b> <a className="btn pri" href="/login" style={{ display: "inline-grid", placeItems: "center", marginTop: 10 }}>الدخول</a></div></>);

  if (!shift) return (
    <>{bar}
      <div style={{ padding: 20, display: "grid", gap: 14, maxWidth: 560 }}>
        <h1 style={{ margin: 0 }}>افتح الوردية</h1>
        {stale && (
          <div className="card" style={{ display: "grid", gap: 10, borderColor: "#FFD21F" }}>
            <b>لديك وردية ما زالت مفتوحة في {stale.loc_name}</b>
            <div style={{ opacity: 0.8 }}>فُتحت {new Date(stale.opened_at).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })} — الكاش أولها {f2(stale.opening_cash)}. لا يمكن فتح وردية جديدة قبل إغلاقها.</div>
            <button className="btn pri" style={{ height: 48 }} onClick={() => resumeShift(stale)}>أكمل في هذه الوردية</button>
            <div style={{ fontSize: 13, opacity: 0.7 }}>إذا أردت العمل في فرع آخر: أكمل فيها، أغلقها من «قفل الوردية»، ثم افتح الجديدة.</div>
          </div>
        )}
        <div className="card" style={{ display: "grid", gap: 12 }}>
          <label className="fld">الفرع<select value={openLoc} onChange={(e) => setOpenLoc(e.target.value)}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <div className="muted" style={{ fontSize: 13 }}>الوردية تبدأ من الآن ({new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}) — بدون عدّ الدرج. وفي النهاية سيظهر لك تقرير بكل طلب والكاش الذي معك.</div>
          <button className="btn pri" style={{ height: 52, fontSize: 17 }} onClick={openShift} disabled={!locs.length || !online || working}>{working ? "…" : "افتح الوردية"}</button>
          {!online && <div className="badmsg">{OFF}</div>}
          {openErr && <div className="badmsg">{openErr}</div>}
          {msg && <div className={msg.ok ? "okmsg" : "badmsg"}>{msg.t}</div>}
        </div>
      </div>
    </>
  );

  if (shift.closing) return (
    <>{bar}
      <div className="card" style={{ margin: 20, display: "grid", gap: 10, maxWidth: 560 }}>
        <h2 style={{ margin: 0 }}>جارٍ إغلاق الوردية</h2>
        <div>الكاش المتوقع في الدرج: <b className="num">{f2(expected)}</b> · المعدود: <b className="num">{f2(shift.closing.counted)}</b></div>
        <div className={shift.closing.counted - expected === 0 ? "okmsg" : "badmsg"}>{shift.closing.counted - expected === 0 ? "الدرج مظبوط" : `${shift.closing.counted - expected > 0 ? "زيادة" : "عجز"} ${f2(Math.abs(shift.closing.counted - expected))} ج`}</div>
        <div className="muted">{online ? (outbox.length ? `جارٍ رفع ${outbox.length} فاتورة وبعدين يقفل…` : "جارٍ الإغلاق…") : "ستُغلق في النظام بمجرد عودة الإنترنت — اترك الجهاز مفتوحاً أو افتحه مرة أخرى عند عودة الإنترنت."}</div>
        {syncErr && <div className="badmsg">{syncErr}</div>}
      </div>
    </>
  );

  return (
    <>
      {bar}
      <div className="noprint" style={{ display: "flex", gap: 8, padding: "10px 16px", flexWrap: "wrap" }}>
        {([["sell", "البيع"], ...(snap?.can_orders ? [["orders", `طلبات الأونلاين (${ord.orders.length})`]] : []), ["list", `تقرير الوردية (${done.length})`], ...(snap?.can_return ? [["return", `مرتجع${rets.length ? ` (${rets.length})` : ""}`]] : []), ["expiry", `الصلاحية${expN ? ` (${expN})` : ""}`], ["close", "اقفل الوردية"]] as [typeof view, string][]).map(([k, l]) => <button key={k} className={view === k ? "btn pri" : "btn"} style={(k === "orders" && ord.fresh.length) || (k === "expiry" && expGone) ? { background: "var(--bad)", color: "#fff", borderColor: "var(--bad)" } : undefined} onClick={() => setView(k)}>{l}</button>)}
        <button className="btn" onClick={() => shift && refreshSnap(shift.loc)} disabled={!online}>حدّث الأسعار والعلب</button>
        <LostDemand source="pos" loc={shift?.loc} items={(snap?.items ?? []).map((i) => ({ id: i.id, name: i.name }))} />
        {syncErr && <span className="badmsg" style={{ margin: 0 }}>الرفع وقف: {syncErr}</span>}
      </div>

      {!!ord.fresh.length && view !== "orders" && (
        <button className="noprint" onClick={() => setView("orders")} style={{ display: "block", width: "calc(100% - 32px)", margin: "0 16px 10px", padding: 14, borderRadius: 12, border: 0, background: "var(--bad)", color: "#fff", fontSize: 17, fontWeight: 800, cursor: "pointer" }}>
          🔔 {ord.fresh.length === 1 ? "طلب أونلاين جديد" : `${ord.fresh.length} طلبات أونلاين جديدة`} — اضغط هنا
        </button>
      )}
      {view === "return" && (
        <div style={{ padding: "0 16px" }}>
          {online ? <ReturnBox key={retKey} shiftClient={shift?.client_id} loc={shift?.loc} onDone={(r) => setRets((x) => [...x, r])} onClose={() => setRetKey((k) => k + 1)} onExchange={(r) => { setExch({ no: r.no, amount: Number(r.refund_cash) }); setCash(String(r.refund_cash)); setRetKey((k) => k + 1); setView("sell"); }} /> : <div className="badmsg">المرتجع محتاج نت</div>}
          {riderIn > 0 && <div className="muted" style={{ marginTop: 8 }}>كاش استلمته من الطيارين في هذه الوردية: {f2(riderIn)} ج — أُضيف للمتوقع في الدرج</div>}
          {rets.length > 0 && <div className="muted" style={{ marginTop: 8 }}>مرتجعات الوردية: {rets.map((r) => `R-${r.no} (${f2(r.total)} ج)`).join(" · ")} — الكاش المُرجَع {f2(retCash)} ج خُصم من المتوقع في الدرج</div>}
        </div>)}
      {view === "expiry" && (
        <div style={{ padding: "0 16px" }}>
          <div className="card" style={{ display: "grid", gap: 6 }}>
            <b>الصلاحية في الفرع ({expN})</b>
            <div className="row" style={{ gap: 6 }}>
              {[[0, "المنتهي فقط"], [1, "متبقٍ يوم"], [2, "متبقٍ يومان"], [3, "3 أيام"], [7, "أسبوع"]].map(([d, l]) => (
                <button key={d} className={(expDays ?? snap?.warn_days ?? 1) === d ? "btn pri" : "btn"} style={{ height: 34 }} onClick={() => setExpDays(Number(d))}>{l}</button>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 13 }}>المنتهي صلاحيته يرفضه الكاشير إذا مُسح. ضع هذه الأطباق جانباً{snap?.can_waste ? " وحوّلها هالك أو تبرعات من الداشبورد" : " وبلّغ المسؤول يحوّلها هالك أو تبرعات"}. (حسب آخر تحديث {snap ? hhmm(snap.at) : ""})</div>
            {expList.map((b) => { const gone = new Date(String(b.exp)).getTime() < Date.now(); const h = Math.round((new Date(String(b.exp)).getTime() - Date.now()) / 36e5); return (
              <div key={b.sn} className="row" style={{ justifyContent: "space-between", borderTop: "1px solid var(--line)", padding: "6px 0", color: gone ? "var(--bad)" : "#b7791f" }}>
                <span><b className="num">#{b.sn}</b> · {snap?.items.find((i) => i.id === b.item_id)?.name ?? ""} · <span className="num">{b.weight}</span></span>
                <b>{gone ? `انتهت منذ ${Math.abs(h) >= 24 ? `${Math.floor(Math.abs(h) / 24)} يوم` : `${Math.abs(h)} ساعة`}` : `متبقٍ ${h >= 24 ? `${Math.floor(h / 24)} يوم` : `${h} ساعة`}`}</b>
              </div>); })}
            {!expN && <div className="muted">لا يوجد شيء انتهت صلاحيته أو اقتربت 👍</div>}
            {snap?.can_waste && shift && <a className="btn pri" href={`/stock/expiry?loc=${shift.loc}`} target="_blank" rel="noreferrer" style={{ display: "inline-grid", placeItems: "center", justifySelf: "start" }}>حوّلهم هالك / تبرعات</a>}
          </div>
        </div>
      )}
      {view === "orders" && <OrdersPanel sb={sb} orders={ord.orders} ack={ord.ack} reload={ord.load} online={online} loc={shift?.loc ?? ""} shiftClient={shift?.client_id ?? null} />}

      {view === "sell" && !online && (
        <div className="noprint" style={{ margin: "0 16px 10px", padding: 18, borderRadius: 12, background: "var(--bad)", color: "#fff", fontSize: 19, fontWeight: 800, textAlign: "center" }}>
          {OFF}
        </div>
      )}
      {view === "sell" && exch && (
        <div className="okmsg" style={{ margin: "0 16px 8px" }}>🔁 تبديل من مرتجع R-{exch.no}: {f2(exch.amount)} ج وُضعت في خانة الكاش — امسح الصنف الجديد، ويدفع العميل الفرق فقط (أو يأخذ الباقي). <button className="btn" style={{ height: 28 }} onClick={() => { setExch(null); setCash(""); }}>إلغاء التبديل</button></div>
      )}
      {view === "sell" && (
        <div className="pos2 noprint">
          <div className="held">
            <button className="held-tab on">الفاتورة الحالية{lines.length ? ` · ${lines.length}` : ""}</button>
            {held.map((h, i) => <button key={h.id} className="held-tab" onClick={() => resume(i)} title="رجّعها">معلّقة {i + 1}{h.label ? ` — ${h.label}` : ""} · {f2(h.lines.reduce((a, l) => a + r2(l.qty * l.unit_price), 0))}</button>)}
            <span className="muted" style={{ fontSize: 12, marginInlineStart: "auto" }}>اختصارات: F2 ادفع · F4 علّق · F8 العميل · Esc اقفل</span>
          </div>
          <div className="pos2-grid">
            <section className="card inv">
              <ScanInput onScan={onScan} placeholder="امسح باركود أو QR أو ملصق الميزان" />
              {unk && (
                <div className="row" style={{ gap: 6, alignItems: "center", background: "#FFF7E6", padding: 8, borderRadius: 10 }}>
                  <span>الباركود <b dir="ltr">{unk.code}</b> غير مسجّل — بِعه بسعر:</span>
                  <input autoFocus inputMode="decimal" dir="ltr" value={unk.price} onChange={(e) => setUnk({ ...unk, price: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") addUnk(); }} style={{ width: 90 }} />
                  <button className="btn pri" onClick={addUnk}>ضيف</button><button className="btn" onClick={() => setUnk(null)}>لا</button>
                </div>
              )}
              <div className="cust">
                {bInfo ? (
                  <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "nowrap" }}>
                    <span className="av">{bInfo.name.trim().slice(0, 1) || "ع"}</span>
                    <div style={{ flex: 1, minWidth: 0 }}><b>{bInfo.name}</b> <span className="muted num" dir="ltr">{bPhone}</span>
                      <div className="muted" style={{ fontSize: 12.5 }}>{bInfo.balance > 0 ? `له رصيد ${f2(bInfo.balance)} ج` : bInfo.balance < 0 ? `عليه ${f2(-bInfo.balance)} ج` : "ليس له رصيد"}</div></div>
                    <button className="btn" style={{ height: 32 }} onClick={() => { setBPhone(""); setBInfo(null); setBUse(false); setBKeep(false); setBDue(false); }}>×</button>
                  </div>
                ) : (
                  <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <input ref={custRef} value={bPhone} onChange={(e) => { setBPhone(e.target.value); setBInfo(null); }} onKeyDown={(e) => { if (e.key === "Enter") findBal(); }} placeholder="موبايل العميل (اختياري) — رصيده ونقاطه" inputMode="tel" dir="auto" style={{ flex: 1, height: 42 }} />
                    <button className="btn" onClick={findBal} style={{ height: 42 }}>دوّر</button>
                  </div>
                )}
                {bNew !== null && (
                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                    <input value={bNew} onChange={(e) => setBNew(e.target.value)} placeholder="عميل جديد — اسمه" style={{ flex: 1 }} />
                    <button className="btn pri" onClick={addBalCust} style={{ height: 40 }}>سجّله</button>
                  </div>
                )}
                {bErr && <div className="badmsg">{bErr}</div>}
              </div>
              {msg && <div className={msg.ok ? "okmsg" : "badmsg"}>{msg.t}</div>}
              <div className="lines">
                {lines.map((l, i) => (
                  <div key={i} className="ln">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{l.name}</b>{l.box_sn && <span className="muted num"> #{l.box_sn}</span>}
                      <div className="muted num" style={{ fontSize: 12.5 }}>{l.qty} {l.unit} × {f2(l.unit_price)}</div>
                      {promo.per[i] > 0 && <div style={{ color: "var(--good)", fontSize: 12.5, fontWeight: 700 }}>عرض: وفّر {f2(promo.per[i])} ج</div>}
                      {l.gift && <div style={{ color: "var(--good)", fontSize: 12.5, fontWeight: 700 }}>🎁 هدية (سعرها {f2(r2(l.qty * (l.list_price ?? 0)))})</div>}
                    </div>
                    {!l.box_sn && Number.isInteger(l.qty) && (
                      <span className="qty">
                        <button className="btn" onClick={() => setLines((L) => L.map((x, j) => (j === i ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))} aria-label="قلّل">−</button>
                        <b className="num">{l.qty}</b>
                        <button className="btn" onClick={() => setLines((L) => L.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))} aria-label="زوّد">+</button>
                      </span>)}
                    <b className="num" style={{ minWidth: 70, textAlign: "left" }}>{f2(r2(l.qty * l.unit_price))}</b>
                    {snap?.can_gift && !l.unknown_code && <button className={l.gift ? "btn pri" : "btn"} title="هدية ببلاش للعميل" style={{ height: 32, padding: "0 8px" }} onClick={() => setLines((L) => L.map((x, j) => (j === i ? (x.gift ? { ...x, gift: false, unit_price: x.list_price ?? x.unit_price, list_price: undefined } : { ...x, gift: true, list_price: x.unit_price, unit_price: 0 }) : x)))}>🎁</button>}
                    <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setLines((L) => L.filter((_, j) => j !== i))} aria-label="إزالة">×</button>
                  </div>
                ))}
                {!lines.length && <div className="muted" style={{ padding: "18px 4px" }}>امسح أول صنف أو اضغط على صنف من الأزرار</div>}
              </div>
              {promo.amt > 0 && <div className="okmsg" style={{ padding: "8px 12px" }}>عرض تم تطبيقه تلقائياً: {promo.names.join(" + ")} — وفّر {f2(promo.amt)} ج</div>}
              <div className="tot">
                <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">{lines.length} صنف · المجموع {f2(sub)}</span>{d > 0 && <span className="muted">{stDisc > 0 ? <>خصم موظفين −{f2(Math.min(stDisc, d))}{d - Math.min(stDisc, d) > 0 ? <> · خصم −{f2(d - Math.min(stDisc, d))}</> : null}</> : <>خصم −{f2(d)}</>}</span>}</div>
                {!dlvOn ? <button className="btn" style={{ justifySelf: "start", height: 36 }} onClick={() => setDlvOn(true)}>＋ توصيل</button> : (
                  <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "nowrap" }}>
                    <span style={{ fontWeight: 700 }}>رسوم التوصيل</span>
                    <input autoFocus value={dlv} onChange={(e) => setDlv(e.target.value)} inputMode="decimal" dir="ltr" placeholder="0" style={{ width: 90, height: 38 }} />
                    <span className="muted">ج</span>
                    <button className="btn" style={{ height: 34, marginInlineStart: "auto" }} onClick={() => { setDlvOn(false); setDlv(""); }} aria-label="إزالة التوصيل">×</button>
                  </div>)}
                {dlvOn && <input value={dlvAddr} onChange={(e) => setDlvAddr(e.target.value)} placeholder="عنوان التوصيل (يُطبع في الفاتورة)" style={{ height: 40 }} />}
                <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}><b>المطلوب</b><b className="num" style={{ fontSize: 32 }}>{f2(total)} ج</b></div>
                <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                  <button className="btn" style={{ height: 56, padding: "0 16px" }} onClick={hold} disabled={!lines.length}>علّق</button>
                  <button className="btn pri" style={{ height: 56, flex: 1, fontSize: 19 }} onClick={() => lines.length ? setPayOpen(true) : bad("الفاتورة فاضية")} disabled={!online}>ادفع {f2(total)} ج</button>
                </div>
              </div>
            </section>
            <section className="keys">
              <input value={kq} onChange={(e) => setKq(e.target.value)} placeholder="دوّر على صنف بالاسم…" style={{ height: 44 }} />
              {!kq.trim() && kfam && (
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <button className="btn" onClick={() => setKfam(null)}>→ الأقسام</button>
                  <b style={{ fontSize: 17 }}>{kfam === "__top" ? "الأكثر مبيعاً" : kfam}</b>
                </div>
              )}
              {!kq.trim() && !kfam && (
                <div className="cats2">
                  <button className="cat2" onClick={() => setKfam("__top")}><span className="cat2-img" style={{ background: "var(--y)", display: "grid", placeItems: "center", fontSize: 30, fontWeight: 800, color: "#0d0d0d" }}>★</span><b>الأكثر مبيعاً</b></button>
                  {fams.map((x) => (
                    <button key={x.f} className="cat2" onClick={() => setKfam(x.f)}>
                      <span className="cat2-img">{x.img ? <img src={x.img} alt="" loading="lazy" /> : <span style={{ fontSize: 28 }}>🛒</span>}</span>
                      <b>{x.f}</b>
                    </button>
                  ))}
                  {!fams.length && <div className="muted">جارٍ تحميل الأقسام…</div>}
                </div>
              )}
              {(!!kq.trim() || !!kfam) && (
                <div className="tiles2">
                  {keyItems.map((it) => (
                    <button key={it.id} className="tile2" onClick={() => tapItem(it)}>
                      <span className="tile2-img">{photoOf.get(it.id) ? <img src={photoOf.get(it.id)!} alt="" loading="lazy" /> : null}</span>
                      <b>{it.name}</b>
                      <span className="muted num">{f2(it.price)}{isKg(it) ? " / كجم" : ""}</span>
                    </button>
                  ))}
                  {!keyItems.length && <div className="muted">{kfam === "__top" ? "الأصناف الأكثر مبيعاً ستظهر هنا تلقائياً" : "لا توجد أصناف"}</div>}
                </div>
              )}
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <button className="btn" onClick={() => { setDrwErr(null); setDrw({ kind: "in", amount: "", reason: "", pin: "" }); }}>إيداع في الدرج</button>
                <button className="btn" onClick={() => { setDrwErr(null); setDrw({ kind: "out", amount: "", reason: "", pin: "" }); }}>صرف من الدرج</button>
                <button className="btn" onClick={() => { setDrwErr(null); setDrw({ kind: "nosale", amount: "", reason: "", pin: "" }); }}>فتح الدرج بدون بيع</button>
                <button className="btn" onClick={() => window.open("/cashier/display", "pos-display", "popup,width=1024,height=600")}>شاشة العميل</button>
                {canApprove && <button className="btn" onClick={() => setPinBox({ pin: "", pin2: "", msg: null })}>رقمي السري للموافقة</button>}
              </div>
            </section>
          </div>
          {wAsk && (
            <div className="sheet-bg" onClick={() => setWAsk(null)}>
              <div className="sheet-box" onClick={(e) => e.stopPropagation()}>
                <b style={{ fontSize: 18 }}>{wAsk.it.name} — {f2(wAsk.it.price)} / كجم</b>
                <input autoFocus value={wAsk.w} onChange={(e) => setWAsk({ ...wAsk, w: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") addKg(); }} placeholder="الوزن بالكيلو" inputMode="decimal" dir="ltr" style={{ height: 52, fontSize: 22 }} />
                <div className="row" style={{ gap: 6 }}>{["0.25", "0.5", "0.75", "1", "1.5", "2"].map((w) => <button key={w} className="btn" onClick={() => setWAsk({ ...wAsk, w })}>{w}</button>)}</div>
                <button className="btn pri" style={{ height: 52 }} onClick={addKg}>ضيف</button>
              </div>
            </div>
          )}
          {drw && (
            <div className="sheet-bg" onClick={() => setDrw(null)}>
              <div className="sheet-box" onClick={(e) => e.stopPropagation()}>
                <b style={{ fontSize: 18 }}>{drw.kind === "in" ? "إيداع في الدرج" : drw.kind === "out" ? "صرف من الدرج" : "فتح الدرج بدون بيع"}</b>
                {drw.kind !== "nosale" && <input autoFocus value={drw.amount} onChange={(e) => setDrw({ ...drw, amount: e.target.value })} placeholder="المبلغ" inputMode="decimal" dir="ltr" style={{ height: 50, fontSize: 20 }} />}
                <div className="chips">{(drw.kind === "in" ? ["فكة الصبح", "فكة من الفرع", "رجوع فلوس صرف"] : drw.kind === "out" ? ["مشتريات للفرع", "مواصلات", "بقشيش طيار", "فكة لفرع آخر"] : ["فكة لعميل", "مراجعة الدرج", "غلطة"]).map((r) => <button key={r} className={drw.reason === r ? "chip on" : "chip"} onClick={() => setDrw({ ...drw, reason: r })}>{r}</button>)}</div>
                <input value={drw.reason} onChange={(e) => setDrw({ ...drw, reason: e.target.value })} placeholder="السبب" />
                {drw.kind === "out" && <input value={drw.pin} onChange={(e) => setDrw({ ...drw, pin: e.target.value })} type="password" inputMode="numeric" dir="ltr" placeholder="رقم المدير السري (لو الصرف كبير)" />}
                {drwErr && <div className="badmsg">{drwErr}</div>}
                <button className="btn pri" style={{ height: 52 }} disabled={working} onClick={saveDrawer}>سجّل</button>
              </div>
            </div>
          )}
          {pinBox && (
            <div className="sheet-bg" onClick={() => setPinBox(null)}>
              <div className="sheet-box" onClick={(e) => e.stopPropagation()}>
                <b style={{ fontSize: 18 }}>رقمك السري للموافقة</b>
                <div className="muted" style={{ fontSize: 13 }}>تكتبه بنفسك على جهاز الكاشير عند الموافقة على خصم أو صرف من الدرج. من ٤ إلى ٦ أرقام، لا تخبر به أحداً.</div>
                <input value={pinBox.pin} onChange={(e) => setPinBox({ ...pinBox, pin: e.target.value })} type="password" inputMode="numeric" dir="ltr" placeholder="الرقم" />
                <input value={pinBox.pin2} onChange={(e) => setPinBox({ ...pinBox, pin2: e.target.value })} type="password" inputMode="numeric" dir="ltr" placeholder="اكتبه مرة أخرى" />
                {pinBox.msg && <div className="badmsg">{pinBox.msg}</div>}
                <button className="btn pri" style={{ height: 50 }} onClick={savePin}>احفظ</button>
              </div>
            </div>
          )}
          {payOpen && (
            <div className="sheet-bg" onClick={() => setPayOpen(false)}>
              <div className="sheet-box paybox2" onClick={(e) => e.stopPropagation()}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}><b style={{ fontSize: 20 }}>الدفع — {f2(total)} ج</b><button className="btn" onClick={() => setPayOpen(false)} aria-label="اقفل">×</button></div>
            <div className="row" style={{ justifyContent: "space-between" }}><span>المجموع</span><b className="num">{f2(sub)}</b></div>
            {!!snap?.promos?.length && (
              <div style={{ display: "grid", gap: 4 }}>
                <input value={pcode} onChange={(e) => setPcode(e.target.value)} placeholder="بروموكود" dir="ltr" style={{ textTransform: "uppercase" }} />
                {promo.amt > 0 && <div className="okmsg" style={{ padding: "6px 10px" }}>عرض: {promo.names.join(" + ")} — {f2(promo.amt)} ج</div>}
                {!!pcode.trim() && !promo.codeOk && <div className="muted" style={{ fontSize: 12 }}>الكود لا ينطبق على هذه الفاتورة</div>}
              </div>
            )}
            {snap?.can_discount ? <label className="fld">خصم على الفاتورة (ج)<input value={disc} onChange={(e) => setDisc(e.target.value)} inputMode="decimal" dir="ltr" /></label> : (
              <details open={!!disc}>
                <summary style={{ cursor: "pointer" }}>خصم بموافقة المدير {discTok ? `— وافق ${discTok.by}` : ""}</summary>
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <input value={disc} onChange={(e) => { setDisc(e.target.value); setDiscTok(null); }} placeholder="الخصم (ج)" inputMode="decimal" dir="ltr" style={{ width: 110 }} />
                  {!discTok && <input value={discPin} onChange={(e) => setDiscPin(e.target.value)} placeholder="رقم المدير السري" type="password" inputMode="numeric" dir="ltr" style={{ flex: 1 }} />}
                  {!discTok && <button className="btn" onClick={approveDisc} disabled={!(Number(disc) > 0) || discPin.length < 4}>وافق</button>}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>المدير يكتب رقمه السري بنفسه على الجهاز. تُسجَّل الموافقة باسمه.</div>
                {discErr && <div className="badmsg">{discErr}</div>}
              </details>)}
            <div className="row" style={{ justifyContent: "space-between", fontSize: 22 }}><span>الإجمالي</span><b className="num">{f2(total)}</b></div>
            <label className="fld">كاش<input value={cash} onChange={(e) => setCash(e.target.value)} inputMode="decimal" dir="ltr" placeholder={f2(total)} /></label>
            <div className="row" style={{ gap: 6 }}>{[total, 50, 100, 200, 500].filter((v, i) => i === 0 || v > total).slice(0, 4).map((v, i) => <button key={i} className="btn" onClick={() => setCash(String(Math.ceil(v)))} style={{ height: 34 }}>{i === 0 ? "مظبوط" : v}</button>)}</div>
            <div className="paym">
              <label className="fld">كارت (فيزا)<input value={card} onChange={(e) => setCard(e.target.value)} inputMode="decimal" dir="ltr" /></label>
              <span />
              {accs.map((x) => (
                <div key={x.id} style={{ display: "contents" }}>
                  <label className="fld">{x.name}{x.number ? <span className="muted num" dir="ltr"> {x.number}</span> : null}<input value={acc[x.id]?.a ?? ""} onChange={(e) => setAcc({ ...acc, [x.id]: { a: e.target.value, r: acc[x.id]?.r ?? "" } })} inputMode="decimal" dir="ltr" /></label>
                  <label className="fld">رقم العملية<input value={acc[x.id]?.r ?? ""} onChange={(e) => setAcc({ ...acc, [x.id]: { a: acc[x.id]?.a ?? "", r: e.target.value } })} dir="ltr" placeholder={Number(acc[x.id]?.a) > 0 ? "إجباري" : ""} /></label>
                </div>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>يمكنك تقسيم الفاتورة على أكثر من طريقة: اكتب مبلغ كل واحدة، والباقي يُحسب كاش. الكاش يُحسب تلقائياً إذا تركته فارغاً.</div>
            <details>
              <summary style={{ cursor: "pointer" }}>على حساب موظف {stInfo ? `— ${stInfo.name}` : ""}</summary>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <input value={stPhone} onChange={(e) => { setStPhone(e.target.value); setStInfo(null); }} onBlur={findStaff} placeholder="موبايل الموظف" inputMode="tel" dir="ltr" style={{ flex: 1 }} />
                <input value={stAmt} onChange={(e) => setStAmt(e.target.value)} placeholder="المبلغ" inputMode="decimal" dir="ltr" style={{ width: 90 }} />
              </div>
              {stInfo && <div className="muted">{stInfo.name} — المتاح آجل {f2(stInfo.available)} ج{stDisc > 0 ? ` · خصم موظفين ${stInfo.discount_pct}% = ${f2(stDisc)} ج` : ""}</div>}
              <div className="muted" style={{ fontSize: 12 }}>اكتب موبايل الموظف حتى لو دفع كاش ليحصل على خصم الموظفين — والمبلغ فقط إذا كان على حسابه.</div>
              {stErr && <div className="badmsg">{stErr}</div>}
            </details>
            <details open={!!ptCode}>
              <summary style={{ cursor: "pointer" }}>نقاط العميل (كود من التطبيق) {ptInfo ? `— ${ptInfo.name}` : ""}</summary>
              <input value={ptCode} onChange={(e) => { setPtCode(e.target.value); if (e.target.value.replace(/\D/g, "").length === 6) checkPts(e.target.value); else setPtInfo(null); }} placeholder="الكود 6 أرقام" inputMode="numeric" dir="ltr" style={{ marginTop: 6, width: "100%", letterSpacing: 4, fontSize: 18 }} />
              {ptInfo && <div className="muted">{ptInfo.name} (…{ptInfo.phone_tail}) — رصيده {ptInfo.balance} نقطة{ptEarn > 0 ? ` · سيكسب ${ptEarn} نقطة` : ""}{ptInfo.no_points ? " · حساب جملة لا يكسب نقاطاً" : ""}</div>}
              {ptInfo && (ptInfo.can_redeem
                ? <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={ptUse} onChange={(e) => setPtUse(e.target.checked)} /> استبدل {ptUse ? `${ptMax} نقطة = ${f2(ptOff)} ج` : "نقاط على هذه الفاتورة"}</label>
                : <div className="muted" style={{ fontSize: 12 }}>الاستبدال من أول {ptInfo.min_redeem} نقطة</div>)}
              <div className="muted" style={{ fontSize: 12 }}>العميل يفتح «نقاطي» في التطبيق ← «كود الفرع». بدون التطبيق لا توجد نقاط.</div>
              {ptErr && <div className="badmsg">{ptErr}</div>}
            </details>
            {snap?.can_credit && (
              <details open={!!crPhone}>
                <summary style={{ cursor: "pointer" }}>آجل لعميل جملة/شركة {crInfo ? `— ${crInfo.company ?? crInfo.name}` : ""}</summary>
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <input value={crPhone} onChange={(e) => { setCrPhone(e.target.value); setCrInfo(null); }} onBlur={findCredit} placeholder="موبايل العميل" inputMode="tel" dir="ltr" style={{ flex: 1 }} />
                  <input value={crAmt} onChange={(e) => setCrAmt(e.target.value)} placeholder={crInfo ? f2(cr) : "المبلغ"} inputMode="decimal" dir="ltr" style={{ width: 90 }} />
                </div>
                {crInfo && (crInfo.blocked ? <div className="badmsg">{crInfo.blocked}</div>
                  : <div className="muted">رصيده {f2(crInfo.balance)} ج — المتاح {f2(crInfo.available)} ج{crInfo.overdue > 0 ? ` · متأخر ${f2(crInfo.overdue)} ج` : ""}</div>)}
                <div className="muted" style={{ fontSize: 12 }}>إذا تركت المبلغ فارغاً، يُسجَّل الباقي كله آجل.</div>
                {crErr && <div className="badmsg">{crErr}</div>}
              </details>)}
            <details open={!!bPhone}>
              <summary style={{ cursor: "pointer" }}>رصيد العميل {bInfo ? `— ${bInfo.name} (${bInfo.balance >= 0 ? `لماذا ${f2(bInfo.balance)}` : `عليه ${f2(-bInfo.balance)}`} ج)` : "(دفع زيادة / أقل / رصيد)"}</summary>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <input value={bPhone} onChange={(e) => { setBPhone(e.target.value); setBInfo(null); }} onBlur={findBal} placeholder="موبايل العميل" inputMode="tel" dir="ltr" style={{ flex: 1 }} />
                <button className="btn" onClick={findBal} style={{ height: 40 }}>دوّر</button>
              </div>
              {bNew !== null && (
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <input value={bNew} onChange={(e) => setBNew(e.target.value)} placeholder="عميل جديد — اسمه" style={{ flex: 1 }} />
                  <button className="btn pri" onClick={addBalCust} style={{ height: 40 }}>سجّله</button>
                </div>
              )}
              {bInfo && (
                <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
                  {bInfo.balance > 0 && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={bUse} onChange={(e) => setBUse(e.target.checked)} /> يدفع من رصيده ({f2(Math.min(bInfo.balance, total))} ج)</label>}
                  <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={bKeep} onChange={(e) => { setBKeep(e.target.checked); if (e.target.checked) setBDue(false); }} /> دفع زيادة — يبقى الباقي رصيداً له بدلاً من أخذه</label>
                  {snap?.can_due && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={bDue} onChange={(e) => { setBDue(e.target.checked); if (e.target.checked) setBKeep(false); }} /> دفع أقل — يُسجَّل الباقي عليه (اكتب ما دفعه في خانة الكاش)</label>}
                  {bUseAmt > 0 && <div className="muted">سيُخصم من رصيده {f2(bUseAmt)} ج</div>}
                  {bOverAmt > 0 && <div className="okmsg">سيبقى رصيداً للعميل: {f2(bOverAmt)} ج (لن يأخذ باقياً)</div>}
                  {bDueAmt > 0 && <div className="badmsg">سيُسجَّل على العميل: {f2(bDueAmt)} ج حتى يسدّد</div>}
                  {bInfo.balance !== 0 && online && (
                    <details style={{ marginTop: 4 }}>
                      <summary style={{ cursor: "pointer", fontWeight: 700 }}>سوّي رصيده من غير فاتورة</summary>
                      <SettleBox key={bInfo.id + ":" + bInfo.balance} customerId={bInfo.id} balance={bInfo.balance} shiftClient={shift?.client_id ?? null} onDone={(b) => { setBInfo({ ...bInfo, balance: b }); setCustTick((x) => x + 1); }} />
                    </details>
                  )}
                  {snap?.can_comp && online && (
                    <details style={{ marginTop: 4 }}>
                      <summary style={{ cursor: "pointer", fontWeight: 700 }}>تعويض للعميل (فلوس / أصناف / هدية)</summary>
                      <CompBox customerId={bInfo.id} shiftClient={shift?.client_id ?? null} onDone={() => { setCustTick((x) => x + 1); findBal(); }} />
                    </details>
                  )}
                </div>
              )}
              {bErr && <div className="badmsg">{bErr}</div>}
            </details>
            {paid > total && <div className="okmsg">الباقي للعميل: {f2(paid - total)} ج</div>}
            <button className="btn pri" onClick={pay} disabled={!lines.length || !online || working} style={{ height: 56, fontSize: 18 }}>{working ? "جارٍ التسجيل…" : `ادفع ${f2(total)} ج`}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {view === "list" && (
        <div className="card noprint" style={{ margin: "0 16px", overflowX: "auto" }}>
          {rep.r ? <ShiftReportView r={rep.r} /> : <div className="muted">{rep.err ?? "جارٍ تحميل التقرير…"}</div>}
          <h2 style={{ marginTop: 14 }}>فواتير الكاشير (للإلغاء والطباعة)</h2>
          <table>
            <thead><tr><th>الفاتورة</th><th>الوقت</th><th>الإجمالي</th><th>كاش / إلكتروني</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              {done.map((s) => (
                <tr key={s.client_id}>
                  <td className="num">{s.no ? `#${s.no}` : s.local_no}</td><td className="num">{hhmm(s.at)}</td><td className="num"><b>{f2(s.total)}</b></td>
                  <td className="num">{f2(s.cash - s.change)} / {f2(s.card)}</td>
                  <td>{s.voided ? <span style={{ color: "var(--bad)" }}>⛔ ملغية — {s.voided}</span> : s.no ? (s.conflicts?.length ? <span style={{ color: "var(--bad)" }}>{s.conflicts.join("، ")}</span> : "متسجّلة ✓") : <span style={{ color: "#b7791f" }}>في انتظار الرفع</span>}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn" style={{ height: 30 }} onClick={() => { setRec(s); setTimeout(printReceipt, 50); }}>اطبع مرة أخرى</button>
                      {snap?.can_void && s.no && !s.voided && online && voidOf !== s.client_id && <button className="btn" style={{ height: 30, color: "var(--bad)" }} onClick={() => { setVoidOf(s.client_id); setVoidWhy(""); setVoidMsg(null); }}>إلغاء الفاتورة</button>}
                    </div>
                    {voidOf === s.client_id && (
                      <div className="row" style={{ gap: 4, marginTop: 4 }}>
                        <input value={voidWhy} onChange={(e) => setVoidWhy(e.target.value)} placeholder="سبب الإلغاء" autoFocus style={{ height: 32, width: 170 }} />
                        <button className="btn pri" style={{ height: 32, background: "var(--bad)" }} disabled={voidWhy.trim().length < 3} onClick={() => doVoid(s)}>الغيها</button>
                        <button className="btn" style={{ height: 32 }} onClick={() => setVoidOf(null)}>لأ</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!done.length && <tr><td colSpan={6} className="muted">لا توجد فواتير في هذه الوردية بعد</td></tr>}
            </tbody>
          </table>
          {voidMsg && <div className={voidMsg.ok ? "okmsg" : "badmsg"}>{voidMsg.t}</div>}
          <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>إلغاء الفاتورة متاح لفواتير الوردية المفتوحة فقط؛ الفواتير القديمة يُعمل لها «مرتجع».</div>
        </div>
      )}

      {view === "close" && (
        <div className="card noprint" style={{ margin: "0 16px", display: "grid", gap: 10, maxWidth: 560 }}>
          {oldDay && <div className="badmsg">هذه الوردية فُتحت يوم {cday(shift.opened_at)} — كل وردية تبدأ وتنتهي في نفس اليوم. أغلقها وافتح وردية جديدة لتبيع.</div>}
          <h2 style={{ margin: 0 }}>تقرير الوردية</h2>
          {rep.r ? <ShiftReportView r={rep.r} /> : <div className="muted">{rep.err ?? "جارٍ تحميل التقرير…"}</div>}
          {(() => {
            const ov = done.filter((x) => x.bal_over && !x.voided), du = done.filter((x) => x.bal_due && !x.voided);
            const st = custCash.rows.filter((x) => !["over", "under", "use"].includes(x.kind));
            if (!ov.length && !du.length && !st.length) return null;
            const K: Record<string, string> = { settle_in: "سدّد ما عليه", settle_out: "رجعناله رصيده", comp: "تعويض كاش", refund: "رد مرتجع" };
            return (
              <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 10, display: "grid", gap: 4 }}>
                <b>أرصدة العملاء في هذه الوردية</b>
                {ov.map((x) => <div key={x.client_id} style={{ color: "#16a34a" }}>دفع زيادة: {x.bal_name} — {f2(x.bal_over!)} ج تُركت رصيداً (فاتورة #{x.no ?? x.local_no})</div>)}
                {du.map((x) => <div key={x.client_id} style={{ color: "var(--bad)" }}>دفع أقل: {x.bal_name} — متبقٍ عليه {f2(x.bal_due!)} ج (فاتورة #{x.no ?? x.local_no})</div>)}
                {st.map((x, i) => <div key={i}>{K[x.kind] ?? x.kind}: {x.customers?.name} — {Number(x.cash) >= 0 ? "دخل الدرج" : "خرج من الدرج"} {f2(Math.abs(Number(x.cash)))} ج</div>)}
                <div className="muted" style={{ fontSize: 12.5 }}>الزيادة بقيت في الدرج ومحسوبة في المتوقع، والأقل ليس في الدرج — والاثنان مسجّلان على العميل حتى التسوية.</div>
              </div>
            );
          })()}
          <div style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 12, display: "grid", gap: 8 }}>
            <b>عدّ الدرج بالفئات</b>
            <div className="den">
              {DEN.map((v) => (
                <label key={v} className="den-row">
                  <span className="den-chip">{v === 0.5 ? "٥٠ ق" : v}</span>
                  <button type="button" className="btn" onClick={() => setDen({ ...den, [v]: String(Math.max(0, (Number(den[String(v)]) || 0) - 1)) })}>−</button>
                  <input value={den[String(v)] ?? ""} onChange={(e) => setDen({ ...den, [v]: e.target.value.replace(/\D/g, "") })} inputMode="numeric" dir="ltr" placeholder="0" />
                  <button type="button" className="btn" onClick={() => setDen({ ...den, [v]: String((Number(den[String(v)]) || 0) + 1) })}>+</button>
                  <span className="muted num" style={{ minWidth: 64, textAlign: "left" }}>{f2((Number(den[String(v)]) || 0) * v)}</span>
                </label>
              ))}
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}><span>المعدود</span><b className="num">{f2(denSum)}</b></div>
            <div className="row" style={{ justifyContent: "space-between" }}><span>المفروض في الدرج</span><b className="num">{f2(expected)}</b></div>
            {denSum > 0 && <div className={Math.abs(denSum - expected) < 0.01 ? "okmsg" : "badmsg"}>{Math.abs(denSum - expected) < 0.01 ? "الدرج مظبوط" : `${denSum > expected ? "زيادة" : "عجز"} ${f2(Math.abs(denSum - expected))} ج`}</div>}
            <div className="muted" style={{ fontSize: 12.5 }}>عُدّ ما في الدرج فعلاً. إذا تركته فارغاً تُغلق الوردية على المتوقع كما كان.</div>
          </div>
          {!!(rep.r as unknown as { by_account?: unknown[] })?.by_account?.length && (
            <div style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 12, display: "grid", gap: 4 }}>
              <b>الدفع الإلكتروني بالحساب</b>
              {(rep.r as unknown as { by_account: { name: string; amount: number; count: number }[] }).by_account.map((x) => <div key={x.name} className="row" style={{ justifyContent: "space-between" }}><span>{x.name} ({x.count})</span><b className="num">{f2(Number(x.amount))}</b></div>)}
            </div>)}
          {rep.r && (rep.r as unknown as { flags?: Flags }).flags && (() => { const f = (rep.r as unknown as { flags: Flags }).flags; const rows: [string, string, boolean][] = [
            ["فواتير ملغاة", String(f.voids), f.voids > 2], ["خصومات", `${f.discounts} (${f2(Number(f.discount_sum))} ج)`, f.discounts > 3], ["مرتجعات", `${f.returns} (${f2(Number(f.returns_sum))} ج)`, f.returns > 2],
            ["فتح الدرج بدون بيع", String(f.nosale), f.nosale > 2], ["موافقات المدير", String(f.approvals), false], ["رقم مدير غلط", String(f.bad_pins), f.bad_pins > 0]];
            return (
              <div style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 12, display: "grid", gap: 4 }}>
                <b>أشياء تحتاج مراجعة</b>
                {rows.map(([l, v, w]) => <div key={l} className="row" style={{ justifyContent: "space-between", color: w ? "var(--bad)" : undefined }}><span>{l}</span><b className="num">{v}</b></div>)}
                {f.drawer.filter((m) => m.kind !== "nosale").map((m, i) => <div key={i} className="muted" style={{ fontSize: 13 }}>{m.kind === "in" ? "إيداع" : "صرف"} {f2(Number(m.amount))} ج — {m.reason}{m.approved ? " (بموافقة المدير)" : ""}</div>)}
              </div>); })()}
          <button className="btn pri" style={{ height: 50 }} disabled={!online || working} onClick={closeShift}>أغلق الوردية — يُضاف هذا الكاش لعهدتي</button>
          {(closeErr || !online) && <div className="badmsg">{closeErr ?? OFF}</div>}
          <div className="muted" style={{ fontSize: 13 }}>الكاش المتوقع في الوردية يُسجَّل عهدة عليك حتى تسلّمه، والعجز أو الزيادة في العدّ يظهران في تقرير الوردية.</div>
        </div>
      )}

      {rec && (() => {
        // نفس شكل فاتورة الطلبات ٨٠ مم (اللي اتعملت من الفاتورة اللي شادي رفعها): لوجو ورقم في بلوك أسود، جدول، إجمالي أسود، طريقة الدفع، باركود، وكلام الإعدادات تحت
        const cfg = (snap?.receipt ?? {}) as { motto?: string; thanks?: string; policy?: string; cs_phone?: string; tax_no?: string; cr_no?: string };
        const no = rec.no ? String(rec.no) : rec.local_no;
        const sub = r2(rec.lines.reduce((a, l) => a + r2(l.qty * l.unit_price), 0));
        const used = new Set<string>([...(rec.cash > 0 ? ["cash"] : []), ...(rec.pay_detail?.length ? rec.pay_detail.map((p) => p.m) : rec.card > 0 ? ["card"] : [])]);
        const accName = (p: { m: string; acc?: number | null }) => p.m === "card" ? "فيزا" : snap?.pay_accounts?.find((a) => a.id === p.acc)?.name ?? (p.m === "instapay" ? "إنستاباي" : "محفظة");
        const dt = new Date(rec.at);
        // خصم كل صنف (زي تصميم شادي): خصم العروض بتاعه + نصيبه من باقي خصم الفاتورة (كود/موظفين/نقاط) بنسبة قيمته
        const lt = rec.lines.map((l) => r2(l.qty * l.unit_price));
        const saves = r2(rec.lines.reduce((a, l) => a + (l.save ?? 0), 0));
        const allDisc = r2(rec.discount + (rec.staff_discount ?? 0) + (rec.points_off ?? 0));
        const rest = Math.max(0, r2(allDisc - saves)); const base = lt.reduce((a, v) => a + v, 0);
        const last = lt.reduce((m, v, i) => (v > 0 ? i : m), -1);
        let given = 0;
        const lineDisc = rec.lines.map((l, i) => {
          let sh = 0;
          if (rest > 0 && base > 0 && lt[i] > 0) { sh = i === last ? r2(rest - given) : r2(rest * lt[i] / base); given = r2(given + sh); }
          return r2((l.save ?? 0) + sh);
        });
        const discParts = [
          saves > 0 ? `عروض${rec.promo_names?.length ? `: ${rec.promo_names.join(" + ")}` : ""}` : "",
          r2(rec.discount - saves) > 0.009 ? `خصم${rec.promo_code ? ` ${rec.promo_code}` : ""}` : "",
          (rec.staff_discount ?? 0) > 0 ? "خصم موظفين" : "",
          (rec.points_off ?? 0) > 0 ? "نقاط" : "",
        ].filter(Boolean);
        const row = (k: string, v?: string | null) => v ? <div className="kv"><span className="k">{k}</span><span className="v">{v}</span></div> : null;
        return (
          <div className="receipt onlyprint rc2" dir="rtl">
            <style id="rc-page">{"@page{size:80mm 200mm;margin:0}"}</style>
            {/* نفس تصميم byraslan_thermal_receipt اللي شادي رفعه */}
            <div className="blk hd"><img src="/logo.png" alt="باي رسلان" /><div className="tag">{cfg.motto || "طازة كل يوم… وبضمير"}</div></div>
            <div className="blk strip ltr">INV-{no}{(rec.delivery_fee ?? 0) > 0 ? " · Delivery" : ""}</div>
            <div className="tot lt"><span>فرع {shift.loc_name}</span><span className="ltr">{dt.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }).replaceAll("-", "/")}  {dt.toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" })}</span></div>
            {((rec.delivery_fee ?? 0) > 0 || rec.cust_name || rec.cust_phone) && (
              <div className="dbox">
                {(rec.delivery_fee ?? 0) > 0 && <div className="cap">بيانات التوصيل</div>}
                {(rec.cust_name ?? (rec as Done).bal_name) && <div className="big">{rec.cust_name ?? (rec as Done).bal_name}</div>}
                {rec.cust_phone && <div className="big ltr" style={{ textAlign: "right" }}>{rec.cust_phone}</div>}
                {rec.delivery_addr && <><div className="cap2">العنوان</div><div className="b">{rec.delivery_addr}</div></>}
              </div>)}
            <div className="sep" />
            <table>
              <thead><tr><th style={{ textAlign: "right" }}>الصنف</th><th>الوزن</th><th>كمية</th><th>السعر</th><th>إجمالي</th></tr></thead>
              <tbody>{rec.lines.map((l, i) => { const kg = !Number.isInteger(l.qty) || l.unit === "كجم" || !!l.box_sn; return (
                <tr key={i}>
                  <td className="b">{l.name}{l.box_sn ? <div className="sub">علبة #{l.box_sn}</div> : null}{l.gift ? <div className="sub">هدية</div> : null}</td>
                  <td className="ltr">{kg ? `${l.qty} ${l.unit}` : "—"}</td>
                  <td className="ltr">{kg ? 1 : l.qty}</td>
                  <td className="ltr">{f2(l.gift ? l.list_price ?? 0 : l.unit_price)}{kg ? `/${l.unit}` : ""}</td>
                  <td className="ltr b">{f2(r2(l.qty * l.unit_price))}{lineDisc[i] > 0 && <div className="sv">(-{f2(lineDisc[i])})</div>}</td>
                </tr>); })}</tbody>
            </table>
            <div className="sep" />
            <div className="tot lt"><span>إجمالي الأصناف</span><span className="ltr">{f2(sub)} ج</span></div>
            <div className="tot lt"><span>إجمالي الخصم</span><span className="ltr">{allDisc > 0 ? `− ${f2(allDisc)}` : f2(0)} ج</span></div>
            {discParts.length > 0 && <div className="cap2" style={{ padding: "0 2mm" }}>{discParts.join(" · ")}</div>}
            <div className="tot lt"><span>رسوم التوصيل</span><span className="ltr">{f2(rec.delivery_fee ?? 0)} ج</span></div>
            <div className="blk grand"><span>الإجمالي المستحق</span><span className="ltr">{f2(rec.total)} ج</span></div>
            {allDisc > 0 && <div className="saved">🎉 وفّرت {f2(allDisc)} ج في هذه الفاتورة</div>}
            <div className="cap" style={{ padding: "6px 2mm 0" }}>طريقة الدفع</div>
            <div className="pays">
              <span className={used.has("cash") ? "pm on" : "pm"}>كاش{used.size > 1 && rec.cash > 0 ? ` ${f2(r2(rec.cash - rec.change))}` : ""}</span>
              {rec.pay_detail?.length ? rec.pay_detail.map((p, i) => <span key={i} className="pm on">{accName(p)} {f2(p.amount)}{p.ref ? ` · ${p.ref}` : ""}</span>) : <><span className={used.has("card") ? "pm on" : "pm"}>فيزا{rec.card > 0 && used.size > 1 ? ` ${f2(rec.card)}` : ""}</span><span className="pm">إنستاباي</span><span className="pm">محفظة</span></>}
              {!!rec.credit && <span className="pm on">آجل {f2(rec.credit)}</span>}
            </div>
            {!!rec.credit && <div className="tot lt"><span>آجل على {rec.credit_name ?? "حساب العميل"}</span><span className="ltr">{f2(rec.credit)} ج</span></div>}
            {!!(rec as Done).bal_use && <div className="tot lt"><span>من رصيد {(rec as Done).bal_name}</span><span className="ltr">{f2((rec as Done).bal_use!)} ج</span></div>}
            {!!(rec as Done).bal_due && <div className="tot lt"><span>متبقٍ على {(rec as Done).bal_name}</span><span className="ltr">{f2((rec as Done).bal_due!)} ج</span></div>}
            {!!(rec as Done).bal_over && <div className="tot lt"><span>تُرك رصيد لـ {(rec as Done).bal_name}</span><span className="ltr">{f2((rec as Done).bal_over!)} ج</span></div>}
            <div className="tot"><span>المدفوع <span className="ltr">{f2(r2(rec.total + rec.change))}</span></span><span>الباقي <span className="ltr">{f2(rec.change)}</span></span></div>
            {!!rec.points_earn && <div className="tot lt"><span>كسبت نقاط</span><span className="ltr">+{rec.points_earn}</span></div>}
            {!!rec.credit && <div style={{ marginTop: 8, borderTop: "1px dashed #000", paddingTop: 12, textAlign: "center" }}>توقيع المستلم: ..................</div>}
            <div className="sep" />
            {/^\d+$/.test(no) && <div className="bc" dangerouslySetInnerHTML={{ __html: barcodeSvg(no, 40, 1.3) }} />}
            <div className="c ltr" style={{ letterSpacing: 2, fontSize: 9.5 }}>INV-{no}</div>
            <div className="blk foot">
              <div className="big">{cfg.thanks || "شكراً لثقتكم في باي رسلان"}</div>
              {cfg.policy && <div className="pol">{cfg.policy}</div>}
              <div>{cfg.cs_phone && <>خدمة العملاء <span className="ltr">{cfg.cs_phone}</span></>}{cfg.cs_phone && (cfg.cr_no || cfg.tax_no) ? " · " : ""}{cfg.cr_no && <>س.ت <span className="ltr">{cfg.cr_no}</span></>}{cfg.tax_no && <> · ض <span className="ltr">{cfg.tax_no}</span></>}</div>
              <div style={{ fontSize: 9, opacity: 0.8 }}>الكاشير: {me.name}</div>
            </div>
          </div>);
      })()}
    </>
  );
}
