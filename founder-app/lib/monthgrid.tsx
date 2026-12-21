import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { T } from "./ui";
import { C } from "./theme";
import { MONTHS, WEEK, ymd } from "./when";

/** شهر كامل: السبت أول الأسبوع، نقطة صفرا تحت اليوم اللي فيه حاجة */
export function MonthGrid({ month, setMonth, sel, onSel, dots, offs }: {
  month: Date; setMonth: (d: Date) => void; sel: string | null; onSel: (d: string) => void;
  dots?: Record<string, number>; offs?: Record<string, boolean>;
}) {
  const y = month.getFullYear(), m = month.getMonth();
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 1) % 7; // السبت = 0
  const n = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const today = ymd(new Date());
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable hitSlop={10} onPress={() => setMonth(new Date(y, m - 1, 1))} style={{ padding: 6 }}><Ionicons name="chevron-forward" size={20} color={C.ink} /></Pressable>
        <T b style={{ fontSize: 16 }}>{MONTHS[m]} {y}</T>
        <Pressable hitSlop={10} onPress={() => setMonth(new Date(y, m + 1, 1))} style={{ padding: 6 }}><Ionicons name="chevron-back" size={20} color={C.ink} /></Pressable>
      </View>
      <View style={{ flexDirection: "row" }}>{WEEK.map((w) => <T key={w} style={{ flex: 1, textAlign: "center", color: C.mid, fontSize: 12 }}>{w}</T>)}</View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: "row" }}>
          {cells.slice(r * 7, r * 7 + 7).map((c, i) => {
            if (!c) return <View key={i} style={{ flex: 1, height: 44 }} />;
            const k = ymd(new Date(y, m, c)); const on = k === sel; const isT = k === today;
            return (
              <Pressable key={i} onPress={() => onSel(k)} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? C.y : "transparent", borderWidth: isT && !on ? 1.5 : 0, borderColor: C.y }}>
                  <T b={on || isT} style={{ textAlign: "center", fontSize: 14.5, color: on ? C.black : offs?.[k] ? C.mid : C.ink }}>{c}</T>
                </View>
                {!!dots?.[k] && <View style={{ position: "absolute", bottom: 1, width: 5, height: 5, borderRadius: 3, backgroundColor: C.y }} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
