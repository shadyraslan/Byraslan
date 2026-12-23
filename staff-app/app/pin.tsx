import { View } from "react-native";
import { router } from "expo-router";
import { Head, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { AttPinCard } from "@/lib/attpin";

/** تغيير الرقم السري بتاع الحضور من موبايل زميل */
export default function Pin() {
  return (
    <View style={{ flex: 1 }}>
      <Head title="رقمك السري للحضور" />
      <View style={{ padding: 18, gap: 12 }}>
        <T style={{ color: C.mid }}>الرقم ده بتستخدمه لما تسجّل حضور أو انصراف من موبايل زميل. اكتب رقم جديد مرتين.</T>
        <AttPinCard force onDone={() => setTimeout(() => router.back(), 1200)} />
      </View>
    </View>
  );
}
