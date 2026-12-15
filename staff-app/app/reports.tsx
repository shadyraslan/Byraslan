import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sb } from "@/lib/supabase";
import { Card, Err, Head, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type B = { loc: string; name: string; type: string; today: number; pos_today: number; online_today: number; n_today: number; yday: number; w7: number; open_orders: number; waste7: number; short: number; came: number; now_in: number };
type R = { see: { sales: boolean; stock: boolean; people: boolean; orders: boolean }; branches: B[]; days: { d: string; v: number }[] | null };
const m = (n: number) => Math.round(Number(n)).toLocaleString("en-US");
const DAY = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** تقاريري: أهم الأرقام — كل واحد يشوف فروعه واللي تسمح بيه صلاحيته بس */
export default function Reports() {
  const ins = useSafeAreaInsets();
  const [r, setR] = useState<R | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("my_reports");
    if (error) setErr(error.message); else { setErr(null); setR(data as R); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const see = r?.see;
  const shops = (r?.branches ?? []).filter((b) => b.type !== "factory" || see?.stock || see?.people);
  const sum = (k: keyof B) => shops.reduce((a, b) => a + Number(b[k] ?? 0), 0);
  const max = Math.max(1, ...(r?.days ?? []).map((d) => Number(d.v)));
  const nothing = see && !see.sales && !see.stock && !see.people && !see.orders;

  const Box = ({ t, v, s, warn }: { t: string; v: string; s?: string; warn?: boolean }) => (
    <View style={{ flex: 1, minWidth: "45%", backgroundColor: warn ? C.redSoft : C.white, borderRadius: 16, borderWidth: 1, borderColor: warn ? C.red : C.border, padding: 12, gap: 2 }}>
      <T style={{ color: C.mid, fontSize: 12.5 }}>{t}</T>
      <T b style={{ fontSize: 20, color: warn ? C.red : C.black }}>{v}</T>
      {!!s && <T style={{ color: C.mid, fontSize: 12 }}>{s}</T>}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Head title="تقاريري" sub="أرقام اليوم وآخر ٧ أيام" />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} />
        {!r && !err && <T style={{ color: C.mid }}>جارٍ التحميل…</T>}
        {nothing && <Card><T>لا توجد تقارير ضمن صلاحياتك.</T></Card>}

        {see?.sales && (
          <Card style={{ backgroundColor: C.black, borderColor: C.black }}>
            <T style={{ color: "#aaa" }}>مبيعات اليوم {shops.length > 1 ? "(كل فروعك)" : ""}</T>
            <T b style={{ color: C.y, fontSize: 30 }}>{m(sum("today"))} ج</T>
            <T style={{ color: "#ccc", fontSize: 13 }}>كاشير {m(sum("pos_today"))} · أونلاين {m(sum("online_today"))} · {sum("n_today")} فاتورة</T>
            <T style={{ color: "#ccc", fontSize: 13 }}>أمس {m(sum("yday"))} ج · آخر ٧ أيام {m(sum("w7"))} ج</T>
            {!!r?.days?.length && (
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, height: 90, marginTop: 10 }}>
                {r.days.map((d) => (
                  <View key={d.d} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                    <View style={{ width: "100%", height: Math.max(3, (Number(d.v) / max) * 64), backgroundColor: C.y, borderRadius: 4 }} />
                    <T style={{ color: "#aaa", fontSize: 10 }}>{DAY[new Date(`${d.d}T12:00:00`).getDay()].slice(0, 3)}</T>
                  </View>
                ))}
              </View>
            )}
          </Card>
        )}

        {shops.map((b) => {
          const boxes = [
            see?.sales && b.type !== "factory" && <Box key="s" t="مبيعات اليوم" v={`${m(b.today)} ج`} s={`أمس ${m(b.yday)} · ٧ أيام ${m(b.w7)}`} />,
            (see?.orders || see?.sales) && b.type !== "factory" && <Box key="o" t="طلبات أونلاين مفتوحة" v={String(b.open_orders)} warn={b.open_orders > 0} />,
            see?.stock && <Box key="sh" t="نواقص تحت الحد الأدنى" v={String(b.short)} s="صنف" warn={b.short > 0} />,
            see?.stock && <Box key="w" t="الهالك آخر ٧ أيام" v={`${m(b.waste7)} ج`} s="بالتكلفة" warn={b.waste7 > 0} />,
            see?.people && <Box key="p" t="الحضور اليوم" v={`${b.now_in} موجود`} s={`${b.came} سجّلوا اليوم`} />,
          ].filter(Boolean);
          if (!boxes.length) return null;
          return (
            <Card key={b.loc}>
              <T b style={{ fontSize: 17 }}>{b.name}</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{boxes}</View>
            </Card>
          );
        })}
        {!!r && <T style={{ color: C.mid, fontSize: 12, textAlign: "center" }}>التفاصيل الكاملة على الموقع من الكمبيوتر.</T>}
      </ScrollView>
    </View>
  );
}
