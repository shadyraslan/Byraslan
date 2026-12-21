import { useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { useIns } from "@/lib/insights";
import { Box, Hero, Screen } from "@/lib/screen";

/** المخزون لكل مكان: القيمة، عدد الأصناف، الناقص، والسالب — اضغط على المكان يطلع الناقص */
export default function Stock() {
  const { d, err, load } = useIns(30);
  const [open, setOpen] = useState<string | null>(null);
  const [low, setLow] = useState<{ name: string; qty: number; min_qty: number }[]>([]);
  const rows = (d?.stock ?? []).filter((x) => Number(x.value) > 0 || x.items > 0 || x.neg > 0);
  const total = rows.reduce((a, x) => a + Number(x.value), 0);
  const max = Math.max(1, ...rows.map((x) => Number(x.value)));
  const toggle = async (id: string) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id); setLow([]);
    const { data } = await sb.rpc("founder_low_stock", { p_loc: id });
    setLow((data ?? []) as typeof low);
  };
  return (
    <Screen title="المخزون" sub="لكل مكان بالتكلفة" err={err} onRefresh={load}>
      <Hero label="قيمة المخزون كله" value={d ? money(total) : "…"} />
      {rows.map((x) => (
        <Box key={x.id}>
          <Pressable onPress={() => toggle(x.id)} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T b style={{ fontSize: 15, flex: 1 }}>{x.name}</T>
              <T b>{money(x.value)}</T>
            </View>
            <View style={{ height: 9, borderRadius: 5, backgroundColor: "#F0EEE8", overflow: "hidden" }}><View style={{ width: `${Math.max(2, (Number(x.value) / max) * 100)}%`, height: "100%", backgroundColor: C.black, borderRadius: 5 }} /></View>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <T style={{ fontSize: 12.5, color: C.mid }}>{x.items} صنف</T>
              {x.low > 0 && <T b style={{ fontSize: 12.5, color: C.amber }}>{x.low} تحت الحد الأدنى</T>}
              {x.neg > 0 && <T b style={{ fontSize: 12.5, color: C.red }}>{x.neg} بالسالب</T>}
              <View style={{ flex: 1 }} />
              {x.low > 0 && <Ionicons name={open === x.id ? "chevron-up" : "chevron-down"} size={16} color={C.mid} />}
            </View>
          </Pressable>
          {open === x.id && low.map((l) => (
            <View key={l.name} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T style={{ fontSize: 13, flex: 1 }}>{l.name}</T><T style={{ fontSize: 13 }}>{Number(l.qty)} من {Number(l.min_qty)}</T>
            </View>
          ))}
        </Box>
      ))}
    </Screen>
  );
}
