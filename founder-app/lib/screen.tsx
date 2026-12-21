import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip, Err, Head, T } from "./ui";
import { C } from "./theme";

/** هيكل شاشة: عنوان + سحب للتحديث + محتوى */
export function Screen({ title, sub, err, onRefresh, children }: { title: string; sub?: string; err?: string | null; onRefresh: () => Promise<void>; children: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  const [r, setR] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.off }}>
      <Head title={title} sub={sub} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={r} onRefresh={async () => { setR(true); await onRefresh(); setR(false); }} />}>
        <Err t={err ?? null} />
        {children}
      </ScrollView>
    </View>
  );
}
export function Box({ title, right, children }: { title?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: C.white, borderRadius: 20, padding: 16, gap: 14 }}>
      {(title || right) && <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><T b style={{ fontSize: 16 }}>{title}</T>{right}</View>}
      {children}
    </View>
  );
}
export function Period({ v, set }: { v: number; set: (n: number) => void }) {
  return <View style={{ flexDirection: "row", gap: 8 }}>{[[7, "أسبوع"], [30, "شهر"], [90, "٣ شهور"]].map(([n, t]) => <Chip key={n} label={t as string} on={v === n} onPress={() => set(n as number)} />)}</View>;
}
export function Hero({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "bad" }) {
  return (
    <View style={{ backgroundColor: C.black, borderRadius: 22, padding: 18, gap: 4 }}>
      <T style={{ color: "#9a9a9a", fontSize: 13 }}>{label}</T>
      <T b style={{ color: tone === "bad" ? "#ff8a8a" : C.y, fontSize: 32 }}>{value}</T>
      {!!note && <T style={{ color: "#9a9a9a", fontSize: 12.5 }}>{note}</T>}
    </View>
  );
}
