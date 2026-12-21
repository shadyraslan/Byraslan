import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { T } from "./ui";
import { C, money } from "./theme";

/** سطر: اسم على اليمين ورقم على الشمال */
export function Line({ a, v, red, bold, sub }: { a: string; v: number; red?: boolean; bold?: boolean; sub?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#F0F0EC" }}>
      <View style={{ flex: 1 }}>
        <T b={bold} style={{ fontSize: 15 }}>{a}</T>
        {!!sub && <T style={{ color: C.mid, fontSize: 12, marginTop: 2 }}>{sub}</T>}
      </View>
      <T b style={{ fontSize: bold ? 17 : 15, color: red ? C.red : C.black }}>{money(v)}</T>
    </View>
  );
}

/** اختيار الشهر: ‹ ديسمبر ٢٠٢٦ › */
export function MonthBar({ label, off, setOff }: { label: string; off: number; setOff: (f: (x: number) => number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingHorizontal: 6, height: 48 }}>
      <Pressable hitSlop={10} onPress={() => setOff((x) => x + 1)} style={{ padding: 8 }}><Ionicons name="chevron-forward" size={20} color={C.black} /></Pressable>
      <T b style={{ fontSize: 16 }}>{label}</T>
      <Pressable hitSlop={10} disabled={off === 0} onPress={() => setOff((x) => Math.max(0, x - 1))} style={{ padding: 8, opacity: off === 0 ? 0.25 : 1 }}><Ionicons name="chevron-back" size={20} color={C.black} /></Pressable>
    </View>
  );
}
