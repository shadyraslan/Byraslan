import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Input, T } from "@/lib/ui";
import { Ionicons } from "@expo/vector-icons";
import { C, money } from "@/lib/theme";
import { useIns } from "@/lib/insights";
import { COL, HBars } from "@/lib/charts";
import { Box, Hero, Period, Screen } from "@/lib/screen";

/** الناس: مين حاضر دلوقتي في كل مكان + الإنتاجية */
export default function People() {
  const [days, setDays] = useState(30);
  const { d, err, load } = useIns(days);
  const [q, setQ] = useState("");
  const staff = (d?.staff ?? []).filter((x) => !q.trim() || x.name.includes(q.trim()) || (x.job ?? "").includes(q.trim()) || x.place.includes(q.trim()));
  const groups = staff.reduce<Record<string, typeof staff>>((g, x) => { (g[x.loc ?? "من غير فرع"] ??= []).push(x); return g; }, {});
  const present = (d?.now ?? []).reduce((a, x) => a + x.people.length, 0);
  return (
    <Screen title="الحضور والإنتاجية" err={err} onRefresh={load}>
      <Hero label="حاضرين دلوقتي" value={d ? `${present} من ${d.staff_total}` : "…"} />
      {d && (
        <Box title="مين فين دلوقتي">
          {!d.now.length && <T style={{ color: C.mid }}>محدش عامل حضور دلوقتي</T>}
          {d.now.map((l) => (
            <View key={l.loc ?? "x"} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T b>{l.name}</T><T b>{l.people.length}</T></View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {l.people.map((p) => <Pressable key={p.id} onPress={() => router.push({ pathname: "/employee", params: { id: p.id } })} style={{ backgroundColor: C.chip, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}><T style={{ fontSize: 12.5 }}>{p.name} · {p.since} ‹</T></Pressable>)}
              </View>
            </View>
          ))}
        </Box>
      )}
      {d && (
        <Box title={`كل الموظفين (${d.staff.length})`}>
          <Input value={q} onChangeText={setQ} placeholder="دوّر باسم أو وظيفة أو «أي مكان»" />
          {Object.entries(groups).map(([loc, list]) => (
            <View key={loc} style={{ gap: 2 }}>
              <T b style={{ color: C.mid, fontSize: 13, marginTop: 6 }}>{loc} · {list.length}</T>
              {list.map((x) => (
                <Pressable key={x.id} onPress={() => router.push({ pathname: "/employee", params: { id: x.id } })} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: x.in ? C.y : C.chip }} />
                  <View style={{ flex: 1 }}><T b>{x.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{[x.job, `📍 ${x.place}`].filter(Boolean).join(" · ")}</T></View>
                  {x.place === "من أي مكان" && <View style={{ backgroundColor: C.y, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T b style={{ color: C.black, fontSize: 11 }}>أي مكان</T></View>}
                  <Ionicons name="chevron-back" size={18} color={C.mid} />
                </Pressable>
              ))}
            </View>
          ))}
          {!staff.length && <T style={{ color: C.mid }}>مفيش حد بالاسم ده</T>}
        </Box>
      )}
      <Period v={days} set={setDays} />
      {!!d?.cashiers.length && <Box title="الكاشير: المبيعات"><HBars rows={d.cashiers.map((x) => ({ label: x.name, onPress: () => router.push({ pathname: "/employee", params: { id: x.id } }), v: Number(x.v), sub: `${x.n} فاتورة · متوسط ${money(Number(x.v) / x.n)}` }))} /></Box>}
      {!!d?.riders.length && <Box title="الطيارين: طلبات اتسلمت"><HBars color={COL.app} fmt={(n) => `${n} طلب`} rows={d.riders.map((x) => ({ label: x.name, v: x.n, sub: x.mins ? `متوسط التوصيل ${x.mins} دقيقة` : undefined }))} /></Box>}
      {!!d?.attendance.length && <Box title="أيام الحضور"><HBars color={COL.pos} fmt={(n) => `${n} يوم`} rows={d.attendance.map((x) => ({ label: x.name, v: x.days, onPress: () => router.push({ pathname: "/employee", params: { id: x.id } }) }))} /></Box>}
    </Screen>
  );
}
