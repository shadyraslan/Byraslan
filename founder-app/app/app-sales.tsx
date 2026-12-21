import { useState } from "react";
import { View } from "react-native";
import { money } from "@/lib/theme";
import { useIns } from "@/lib/insights";
import { COL, DayBars, HBars, Kpi } from "@/lib/charts";
import { Box, Hero, Period, Screen } from "@/lib/screen";

/** تطبيق باي رسلان لوحده: الطلبات والمبيعات والعملاء وأكتر الأصناف */
export default function AppSales() {
  const [days, setDays] = useState(30);
  const { d, err, load } = useIns(days);
  const a = d?.app;
  const cancelPct = a && a.orders ? Math.round((a.cancelled / a.orders) * 100) : 0;
  return (
    <Screen title="تطبيق باي رسلان" sub="مبيعات التطبيق لوحده" err={err} onRefresh={load}>
      <Period v={days} set={setDays} />
      <Hero label={`مبيعات التطبيق آخر ${days} يوم`} value={a ? money(a.sales) : "…"} note={a ? `${a.delivered} طلب اتسلّم` : undefined} />
      {a && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Kpi t="كل الطلبات" v={String(a.orders)} />
          <Kpi t="اتلغى" v={`${a.cancelled} (${cancelPct}%)`} tone={cancelPct > 15 ? "bad" : undefined} />
          <Kpi t="متوسط الطلب" v={money(a.avg)} />
          <Kpi t="عملاء طلبوا" v={String(a.customers)} />
          <Kpi t="رسوم التوصيل" v={money(a.delivery_fees)} />
        </View>
      )}
      {d && <Box title="كل يوم"><DayBars data={d.daily.map((x) => ({ d: x.d, pos: 0, app: Number(x.app), other: 0 }))} h={120} /></Box>}
      {!!d?.app_top.length && <Box title="أكتر الأصناف بيعًا على التطبيق"><HBars color={COL.app} rows={d.app_top.map((x) => ({ label: x.name, v: Number(x.v), sub: `${Number(x.q)} وحدة` }))} /></Box>}
    </Screen>
  );
}
