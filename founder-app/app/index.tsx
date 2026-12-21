import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { Err, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { monthLabel, useBoard } from "@/lib/board";
import { useIns } from "@/lib/insights";
import { COL, DayBars, Legend } from "@/lib/charts";

const hello = () => { const h = new Date().getHours(); return h < 12 ? "صباح الخير" : "مساء الخير"; };

/** الرئيسية: فلوسك دلوقتي + الشهر ده في ٣ أرقام + الأزرار */
export default function Home() {
  const ins = useSafeAreaInsets();
  const { b, err, load } = useBoard(0);
  const [name, setName] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const ins14 = useIns(14);
  const [unread, setUnread] = useState(0);
  useEffect(() => { sb.rpc("chat_unread").then(({ data }) => setUnread(Number(typeof data === "number" ? data : (data as { total?: number } | null)?.total ?? 0) || 0)); }, []);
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
  const Tile = ({ ic, t, to, n, bg, half }: { ic: keyof typeof Ionicons.glyphMap; t: string; to: string; n?: number; bg: string; half?: boolean }) => (
    <Pressable onPress={() => router.push(to as never)} style={({ pressed }) => ({ width: half ? "48.5%" : "31.5%", backgroundColor: C.white, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}><Ionicons name={ic} size={24} color="#fff" /></View>
      <T b style={{ fontSize: 12.5, textAlign: "center" }} numberOfLines={2}>{t}</T>
      {!!n && <View style={{ position: "absolute", top: 8, left: 8, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.red, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}><T b style={{ color: C.white, fontSize: 11.5 }}>{n}</T></View>}
    </Pressable>
  );
  const Group = ({ t, children }: { t: string; children: React.ReactNode }) => (
    <View style={{ gap: 10 }}>
      <T b style={{ fontSize: 14, color: "#666" }}>{t}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>{children}</View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.off }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.y} onRefresh={async () => { setRefreshing(true); await Promise.all([load(), ins14.load()]); setRefreshing(false); }} />}>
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

          {ins14.d && (
            <Pressable onPress={() => router.push("/sales")} style={{ backgroundColor: C.white, borderRadius: 20, padding: 16, gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T b style={{ fontSize: 15 }}>المبيعات آخر ١٤ يوم</T>
                <T style={{ color: C.mid, fontSize: 12.5 }}>التفاصيل ‹</T>
              </View>
              <DayBars data={ins14.d.daily} h={90} />
              <Legend items={[[COL.pos, "الفروع"], [COL.app, "التطبيق"], [COL.other, "أونلاين تاني"]]} />
            </Pressable>
          )}

          <Group t="الشغل">
            <Tile ic="stats-chart" t="المبيعات" to="/sales" bg="#121212" />
            <Tile ic="phone-portrait" t="تطبيق باي رسلان" to="/app-sales" bg="#E0A800" />
            <Tile ic="pulse" t="لايف" to="/live" bg="#EF4444" />
            <Tile ic="people" t="الحضور والإنتاجية" to="/people" bg="#2563EB" />
            <Tile ic="cube" t="المخزون" to="/stock" bg="#0EA5E9" />
            <Tile ic="bar-chart" t="التقارير" to="/reports" bg="#6366F1" />
          </Group>
          <Group t="الفلوس">
            <Tile ic="wallet" t="الخزن والبنوك" to="/money" bg="#0F766E" />
            <Tile ic="trending-up" t="أرباح الشهر" to="/pnl" bg="#16A34A" />
            <Tile ic="cash" t="المرتبات" to="/payroll" bg="#7C3AED" />
          </Group>
          <Group t="ليك">
            <Tile half ic="receipt" t="مصروفاتي" to="/payments" n={b?.waiting.payments_returned} bg="#B45309" />
            <Tile half ic="checkmark-done" t="الموافقات" to="/approvals" n={b?.waiting.approvals} bg="#DC2626" />
            <Tile half ic="briefcase" t="المشاريع" to="/projects" bg="#9333EA" />
            <Tile half ic="chatbubbles" t="المحادثات" to="/chat" n={unread} bg="#0891B2" />
          </Group>
        </View>
      </ScrollView>
    </View>
  );
}
