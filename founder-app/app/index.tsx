import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { Err, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { monthLabel, useBoard } from "@/lib/board";

const hello = () => { const h = new Date().getHours(); return h < 12 ? "صباح الخير" : "مساء الخير"; };

/** الرئيسية: فلوسك دلوقتي + الشهر ده في ٣ أرقام + الأزرار */
export default function Home() {
  const ins = useSafeAreaInsets();
  const { b, err, load } = useBoard(0);
  const [name, setName] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { sb.auth.getUser().then(async ({ data }) => { const { data: p } = await sb.from("profiles").select("name").eq("id", data.user?.id ?? "").maybeSingle(); setName(((p?.name as string) ?? "").split(" ")[0]); }); }, []);

  const safes = (b?.money ?? []).filter((x) => !x.code.startsWith("112") && !x.code.startsWith("1113") && !x.code.startsWith("1114")).reduce((a, x) => a + Number(x.bal), 0);
  const banks = (b?.money ?? []).filter((x) => x.code.startsWith("112")).reduce((a, x) => a + Number(x.bal), 0);
  const total = (b?.money ?? []).reduce((a, x) => a + Number(x.bal), 0);
  const net = b ? Number(b.pnl.sales) - Number(b.pnl.cogs) - Number(b.pnl.opex) : 0;

  const Stat = ({ t, v, color }: { t: string; v: number; color?: string }) => (
    <View style={{ flex: 1, gap: 4 }}>
      <T style={{ color: C.mid, fontSize: 12.5 }}>{t}</T>
      <T b style={{ fontSize: 17, color: color ?? C.black }}>{b ? money(v) : "…"}</T>
    </View>
  );
  const Tile = ({ ic, t, to, n, wide }: { ic: keyof typeof Ionicons.glyphMap; t: string; to: string; n?: number; wide?: boolean }) => (
    <Pressable onPress={() => router.push(to as never)} style={({ pressed }) => ({ width: wide ? "100%" : "48%", aspectRatio: wide ? 2.9 : 1.35, backgroundColor: C.white, borderRadius: 20, padding: 16, justifyContent: "space-between", opacity: pressed ? 0.7 : 1, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 })}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.ySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name={ic} size={23} color={C.black} /></View>
        {!!n && <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: C.red, alignItems: "center", justifyContent: "center", paddingHorizontal: 7 }}><T b style={{ color: C.white, fontSize: 13 }}>{n}</T></View>}
      </View>
      <T b style={{ fontSize: 16 }}>{t}</T>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.off }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.y} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={{ backgroundColor: C.black, paddingTop: ins.top + 14, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: 18 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <T style={{ color: "#8a8a8a", fontSize: 13 }}>{hello()}</T>
              <T b style={{ color: C.white, fontSize: 20 }}>{name || "يا ريس"}</T>
            </View>
            <Pressable hitSlop={10} onPress={() => sb.auth.signOut()} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "#1c1c1c", alignItems: "center", justifyContent: "center" }}><Ionicons name="log-out-outline" size={20} color="#bbb" /></Pressable>
          </View>
          <Pressable onPress={() => router.push("/money")} style={{ gap: 6 }}>
            <T style={{ color: "#9a9a9a", fontSize: 13 }}>فلوسك دلوقتي</T>
            <T b style={{ color: C.y, fontSize: 38, letterSpacing: 0.5 }}>{b ? money(total) : "…"}</T>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ backgroundColor: "#1c1c1c", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}><T style={{ color: "#ddd", fontSize: 12.5 }}>الخزن {b ? money(safes) : ""}</T></View>
              <View style={{ backgroundColor: "#1c1c1c", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}><T style={{ color: banks < 0 ? "#ff8a8a" : "#ddd", fontSize: 12.5 }}>البنوك {b ? money(banks) : ""}</T></View>
            </View>
          </Pressable>
        </View>

        <View style={{ padding: 16, gap: 16 }}>
          <Err t={err} />
          <Pressable onPress={() => router.push("/pnl")} style={{ backgroundColor: C.white, borderRadius: 20, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T b style={{ fontSize: 15 }}>{b ? monthLabel(b.month) : "الشهر ده"}</T>
              <T style={{ color: C.mid, fontSize: 12.5 }}>التفاصيل ‹</T>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Stat t="المبيعات" v={Number(b?.pnl.sales ?? 0)} />
              <Stat t="المصروفات" v={Number(b?.pnl.opex ?? 0)} />
              <Stat t="صافي الربح" v={net} color={net < 0 ? C.red : C.green} />
            </View>
          </Pressable>

          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>
            <Tile ic="receipt-outline" t="مصروفاتي" to="/payments" n={b?.waiting.payments_returned} />
            <Tile ic="checkmark-done-outline" t="الموافقات" to="/approvals" n={b?.waiting.approvals} />
            <Tile ic="pulse-outline" t="لايف" to="/live" />
            <Tile ic="wallet-outline" t="الخزن والبنوك" to="/money" />
            <Tile ic="trending-up-outline" t="أرباح الشهر" to="/pnl" />
            <Tile ic="people-outline" t="المرتبات" to="/payroll" />
            <Tile ic="bar-chart-outline" t="التقارير" to="/reports" wide />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
