import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, ScrollView, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sb } from "@/lib/supabase";
import { Card, Err, Head, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type L = {
  at: string; see: Record<string, boolean>;
  sales?: { total: number; n: number; last_hour: number; online: number; by_branch: { loc: string; name: string; pos: number; n: number; online: number; last_at: string | null }[]; recent: { no: number; at: string; total: number; branch: string; cashier: string | null; pay: string }[]; orders: Record<string, number> | null };
  prod?: { boxes: number; kg: number; last_at: string | null; running: number; by_item: { name: string; n: number; kg: number }[] };
  money?: { drawers: { branch: string; cashier: string | null; since: string; cash: number }[]; expenses: number; expenses_pending: number; electronic: number; credit: number; voids: number };
  stock?: { waste: number; transit: number; received: number };
  people?: { came: number; now_in: number };
};
const m = (n: number) => Math.round(Number(n)).toLocaleString("en-US");
const tm = (s: string | null) => (s ? new Date(s).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : "—");
const ago = (s: string | null) => { if (!s) return "لا يوجد بيع اليوم"; const n = Math.round((Date.now() - new Date(s).getTime()) / 60000); return n < 1 ? "الآن" : n < 60 ? `منذ ${n} د` : `منذ ${Math.round(n / 60)} س`; };
const OST: Record<string, string> = { new: "جديد", accepted: "تم القبول", preparing: "قيد التجهيز", ready: "جاهز", out: "مع الطيار" };

/** لايف: المبيعات والفلوس والإنتاج الآن — تتحدّث كل ١٥ ثانية طول ما الشاشة مفتوحة */
export default function Live() {
  const ins = useSafeAreaInsets();
  const [d, setD] = useState<L | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const on = useRef(false);
  const tick = useCallback(async () => {
    const { data, error } = await sb.rpc("live_board");
    if (error) setErr(error.message); else { setErr(null); setD(data as L); }
  }, []);
  useFocusEffect(useCallback(() => {
    on.current = true; tick();
    const iv = setInterval(() => { if (on.current && AppState.currentState === "active") tick(); }, 15000);
    return () => { on.current = false; clearInterval(iv); };
  }, [tick]));
  useEffect(() => () => { on.current = false; }, []);

  const Box = ({ t, v, s, warn }: { t: string; v: string; s?: string; warn?: boolean }) => (
    <View style={{ flex: 1, minWidth: "45%", backgroundColor: warn ? C.redSoft : C.white, borderRadius: 16, borderWidth: 1, borderColor: warn ? C.red : C.border, padding: 12, gap: 2 }}>
      <T style={{ color: C.mid, fontSize: 12.5 }}>{t}</T><T b style={{ fontSize: 20, color: warn ? C.red : C.black }}>{v}</T>{!!s && <T style={{ color: C.mid, fontSize: 12 }}>{s}</T>}
    </View>
  );
  const Sec = ({ t }: { t: string }) => <T b style={{ fontSize: 16, marginTop: 4 }}>{t}</T>;

  return (
    <View style={{ flex: 1 }}>
      <Head title="لايف 🔴" sub={d ? `آخر تحديث ${tm(d.at)} · كل ١٥ ثانية` : "جارٍ التحميل…"} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 + ins.bottom }}>
        <Err t={err} />
        {d?.sales && (
          <>
            <Card style={{ backgroundColor: C.black, borderColor: C.black }}>
              <T style={{ color: "#aaa" }}>مبيعات اليوم (كاشير + أونلاين)</T>
              <T b style={{ color: C.y, fontSize: 32 }}>{m(d.sales.total + d.sales.online)} ج</T>
              <T style={{ color: "#ccc", fontSize: 13 }}>{d.sales.n} فاتورة · آخر ساعة {m(d.sales.last_hour)} ج · أونلاين {m(d.sales.online)}</T>
            </Card>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {d.sales.by_branch.map((b) => <Box key={b.loc} t={b.name} v={`${m(b.pos + b.online)} ج`} s={`${b.n} فاتورة · ${ago(b.last_at)}`} />)}
              {Object.entries(d.sales.orders ?? {}).filter(([k]) => OST[k]).map(([k, n]) => <Box key={k} t={`أونلاين: ${OST[k]}`} v={String(n)} warn={k === "new"} />)}
            </View>
            <Card>
              <T b>آخر الفواتير</T>
              {d.sales.recent.map((r) => (
                <View key={r.no} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.border }}>
                  <T style={{ color: C.mid, fontSize: 12, width: 58 }}>{tm(r.at)}</T>
                  <T style={{ flex: 1 }} numberOfLines={1}>{r.branch} · {r.pay}</T>
                  <T b>{m(r.total)} ج</T>
                </View>
              ))}
              {!d.sales.recent.length && <T style={{ color: C.mid }}>لا توجد فواتير اليوم بعد</T>}
            </Card>
          </>
        )}
        {d?.money && (
          <>
            <Sec t="الفلوس" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Box t="كاش في الأدراج الآن" v={`${m(d.money.drawers.reduce((a, x) => a + Number(x.cash), 0))} ج`} s={`${d.money.drawers.length} وردية مفتوحة`} />
              <Box t="إلكتروني اليوم" v={`${m(d.money.electronic)} ج`} />
              <Box t="آجل اليوم" v={`${m(d.money.credit)} ج`} />
              <Box t="مصروفات اليوم" v={`${m(d.money.expenses)} ج`} s={d.money.expenses_pending ? `${d.money.expenses_pending} في انتظار الموافقة` : undefined} warn={d.money.expenses_pending > 0} />
              {d.money.voids > 0 && <Box t="فواتير ملغاة اليوم" v={String(d.money.voids)} warn />}
            </View>
            {d.money.drawers.map((x, i) => (
              <Card key={i}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T b>{x.branch}</T><T b>{m(x.cash)} ج</T></View>
                <T style={{ color: Date.now() - new Date(x.since).getTime() > 20 * 3600e3 ? C.red : C.mid, fontSize: 12.5 }}>{x.cashier} · مفتوحة من {new Date(x.since).toLocaleDateString("ar-EG")} {tm(x.since)}</T>
              </Card>
            ))}
          </>
        )}
        {d?.prod && (
          <>
            <Sec t="الإنتاج" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Box t="علب اليوم" v={String(d.prod.boxes)} s={`${d.prod.kg} كجم · آخر علبة ${tm(d.prod.last_at)}`} />
              <Box t="أوامر إنتاج جارية" v={String(d.prod.running)} />
            </View>
            {d.prod.by_item.map((x) => <T key={x.name} style={{ fontSize: 13 }}>• {x.name}: {x.n} علبة ({x.kg} كجم)</T>)}
          </>
        )}
        {(d?.stock || d?.people) && (
          <>
            <Sec t="المخزون والناس" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {d.stock && <Box t="هالك اليوم" v={`${m(d.stock.waste)} ج`} warn={d.stock.waste > 0} />}
              {d.stock && <Box t="تحويلات في الطريق" v={String(d.stock.transit)} />}
              {d.people && <Box t="موجودين الآن" v={String(d.people.now_in)} s={`${d.people.came} سجّلوا اليوم`} />}
            </View>
          </>
        )}
        {d && !Object.values(d.see).some(Boolean) && <Card><T>لا توجد أرقام ضمن صلاحياتك.</T></Card>}
      </ScrollView>
    </View>
  );
}
