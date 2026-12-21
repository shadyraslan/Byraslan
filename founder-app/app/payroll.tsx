import { RefreshControl, ScrollView, View } from "react-native";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Card, Err, Head, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { monthLabel, monthOf, useBoard } from "@/lib/board";
import { Line, MonthBar } from "@/lib/parts";

const PST: Record<string, [string, "ok" | "wait" | "bad" | "y"]> = { draft: ["مسودة", "y"], sent: ["مستني الاعتماد", "wait"], approved: ["معتمد", "ok"], paid: ["اتصرف", "ok"] };

/** مرتبات الشهر: الإجمالي والخصومات والصافي ولكل فرع */
export default function Payroll() {
  const ins = useSafeAreaInsets();
  const [off, setOff] = useState(0);
  const { b, err, load } = useBoard(off);
  const [refreshing, setRefreshing] = useState(false);
  const p = b?.payroll;
  return (
    <View style={{ flex: 1 }}>
      <Head title="المرتبات" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <MonthBar label={monthLabel(monthOf(off))} off={off} setOff={setOff} />
        <Err t={err} />
        {b && (!p || !p.people) && <Card><T style={{ color: C.mid, textAlign: "center" }}>مرتبات الشهر ده لسه ما اتحسبتش</T></Card>}
        {p && p.people > 0 && (
          <>
            <Card style={{ backgroundColor: C.black, borderColor: C.black, gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T style={{ color: "#9a9a9a" }}>الصافي المطلوب صرفه</T>
                <Badge t={PST[p.status]?.[0] ?? p.status} kind={PST[p.status]?.[1] ?? "y"} />
              </View>
              <T b style={{ color: C.y, fontSize: 30 }}>{money(p.net)}</T>
              <T style={{ color: "#9a9a9a", fontSize: 12.5 }}>{p.people} موظف</T>
            </Card>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              <Line a="الإجمالي قبل الخصومات" v={Number(p.gross)} />
              <Line a="الخصومات" v={Number(p.deductions)} />
              <Line a="الصافي" v={Number(p.net)} bold />
            </Card>
            <T b style={{ fontSize: 15, marginTop: 6 }}>لكل فرع</T>
            <Card style={{ gap: 0, paddingVertical: 4 }}>{p.by_loc.map((x) => <Line key={x.name} a={x.name} sub={`${x.n} موظف`} v={Number(x.net)} />)}</Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}
