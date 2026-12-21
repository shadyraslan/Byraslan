import { RefreshControl, ScrollView, View } from "react-native";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Err, Head, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { monthLabel, monthOf, useBoard } from "@/lib/board";
import { Line, MonthBar } from "@/lib/parts";

const pct = (a: number, b: number) => (b ? ` (${Math.round((a / b) * 100)}%)` : "");

/** أرباح وخسائر الشهر: الإجمالي، لكل فرع، والمصروفات بالتفصيل */
export default function Pnl() {
  const ins = useSafeAreaInsets();
  const [off, setOff] = useState(0);
  const { b, err, load } = useBoard(off);
  const [refreshing, setRefreshing] = useState(false);
  const s = Number(b?.pnl.sales ?? 0), cg = Number(b?.pnl.cogs ?? 0), ox = Number(b?.pnl.opex ?? 0);
  const gp = s - cg, np = gp - ox;
  return (
    <View style={{ flex: 1 }}>
      <Head title="أرباح الشهر" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <MonthBar label={monthLabel(monthOf(off))} off={off} setOff={setOff} />
        <Err t={err} />
        <Card style={{ backgroundColor: C.black, borderColor: C.black, gap: 4 }}>
          <T style={{ color: "#9a9a9a" }}>صافي الربح</T>
          <T b style={{ color: np < 0 ? "#ff8a8a" : C.y, fontSize: 30 }}>{b ? money(np) : "…"}</T>
          {b && <T style={{ color: "#9a9a9a", fontSize: 12.5 }}>من مبيعات {money(s)}{pct(np, s)}</T>}
        </Card>
        {b && (
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            <Line a="المبيعات" v={s} />
            <Line a="تكلفة البضاعة والهالك" v={cg} />
            <Line a={`مجمل الربح${pct(gp, s)}`} v={gp} bold />
            <Line a="المصروفات" v={ox} />
            <Line a={`صافي الربح${pct(np, s)}`} v={np} bold red={np < 0} />
          </Card>
        )}
        {!!b?.branches.length && <T b style={{ fontSize: 15, marginTop: 6 }}>لكل فرع</T>}
        {!!b?.branches.length && (
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {b.branches.map((x) => { const n = Number(x.sales) - Number(x.cogs) - Number(x.opex); return <Line key={x.loc ?? "x"} a={x.name} sub={`مبيعات ${money(x.sales)} · مصروفات ${money(Number(x.cogs) + Number(x.opex))}`} v={n} red={n < 0} />; })}
          </Card>
        )}
        {!!b?.expenses.length && <T b style={{ fontSize: 15, marginTop: 6 }}>المصروفات</T>}
        {!!b?.expenses.length && (
          <Card style={{ gap: 0, paddingVertical: 4 }}>{b.expenses.map((x) => <Line key={x.name} a={x.name} v={Number(x.v)} />)}</Card>
        )}
        {b && !s && !ox && <T style={{ color: C.mid, textAlign: "center" }}>مفيش حركة في الشهر ده</T>}
      </ScrollView>
    </View>
  );
}
