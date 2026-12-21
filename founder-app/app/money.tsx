import { RefreshControl, ScrollView, View } from "react-native";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Err, Head, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { useBoard } from "@/lib/board";
import { Line } from "@/lib/parts";

/** الخزن والبنوك + اللي لينا واللي علينا */
export default function Money() {
  const ins = useSafeAreaInsets();
  const { b, err, load } = useBoard(0);
  const [refreshing, setRefreshing] = useState(false);
  const total = (b?.money ?? []).reduce((a, x) => a + Number(x.bal), 0);
  return (
    <View style={{ flex: 1 }}>
      <Head title="الخزن والبنوك" sub="الأرصدة من الدفتر العام لحد دلوقتي" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} />
        <Card style={{ backgroundColor: C.black, borderColor: C.black, gap: 4 }}>
          <T style={{ color: "#9a9a9a" }}>الإجمالي</T>
          <T b style={{ color: C.y, fontSize: 30 }}>{b ? money(total) : "…"}</T>
        </Card>
        {b && (
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {b.money.map((x) => <Line key={x.code} a={x.name} v={Number(x.bal)} red={Number(x.bal) < 0} />)}
          </Card>
        )}
        {b && (
          <>
            <T b style={{ fontSize: 15, marginTop: 6 }}>لينا ببرّه</T>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              <Line a="عملاء آجل" v={Number(b.receivable.customers)} />
              <Line a="طلبات أونلاين لسه ما اتحصّلتش" v={Number(b.receivable.online)} />
              <Line a="عُهد مع الموظفين" v={Number(b.receivable.custody)} />
            </Card>
            <T b style={{ fontSize: 15, marginTop: 6 }}>علينا</T>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              <Line a="للموردين" v={Number(b.receivable.suppliers)} red />
            </Card>
            <T b style={{ fontSize: 15, marginTop: 6 }}>البضاعة</T>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              <Line a="المخزون بالتكلفة" v={Number(b.receivable.stock)} />
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}
