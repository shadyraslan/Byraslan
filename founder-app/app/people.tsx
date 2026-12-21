import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { useIns } from "@/lib/insights";
import { COL, HBars } from "@/lib/charts";
import { Box, Hero, Period, Screen } from "@/lib/screen";

/** الناس: مين حاضر دلوقتي في كل مكان + الإنتاجية */
export default function People() {
  const [days, setDays] = useState(30);
  const { d, err, load } = useIns(days);
  const present = (d?.now ?? []).reduce((a, x) => a + x.people.length, 0);
  return (
    <Screen title="الحضور والإنتاجية" err={err} onRefresh={load}>
      <Hero label="حاضرين دلوقتي" value={d ? `${present} من ${d.staff_total}` : "…"} />
      {d && (
        <Box title="مين فين دلوقتي">
          {!d.now.length && <T style={{ color: C.mid }}>محدش عامل حضور دلوقتي</T>}
          {d.now.map((l) => (
            <View key={l.loc ?? "x"} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T b>{l.name}</T><T b style={{ color: C.green }}>{l.people.length}</T></View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {l.people.map((p) => <Pressable key={p.id} onPress={() => router.push({ pathname: "/employee", params: { id: p.id } })} style={{ backgroundColor: "#F4F2EC", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}><T style={{ fontSize: 12.5 }}>{p.name} · {p.since} ‹</T></Pressable>)}
              </View>
            </View>
          ))}
        </Box>
      )}
      <Period v={days} set={setDays} />
      {!!d?.cashiers.length && <Box title="الكاشير: المبيعات"><HBars rows={d.cashiers.map((x) => ({ label: x.name, onPress: () => router.push({ pathname: "/employee", params: { id: x.id } }), v: Number(x.v), sub: `${x.n} فاتورة · متوسط ${money(Number(x.v) / x.n)}` }))} /></Box>}
      {!!d?.riders.length && <Box title="الطيارين: طلبات اتسلمت"><HBars color={COL.app} fmt={(n) => `${n} طلب`} rows={d.riders.map((x) => ({ label: x.name, v: x.n, sub: x.mins ? `متوسط التوصيل ${x.mins} دقيقة` : undefined }))} /></Box>}
      {!!d?.attendance.length && <Box title="أيام الحضور"><HBars color="#16a34a" fmt={(n) => `${n} يوم`} rows={d.attendance.map((x) => ({ label: x.name, v: x.days, onPress: () => router.push({ pathname: "/employee", params: { id: x.id } }) }))} /></Box>}
    </Screen>
  );
}
