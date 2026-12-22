import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { sb, errMsg } from "./supabase";
import { Card, Err, T } from "./ui";
import { C } from "./theme";

type B = { in: boolean; on?: boolean; manual?: boolean; since?: string; used_min?: number; break_min?: number; left_min?: number; times?: number };

/** «توقف للراحة» ↔ «عودة للعمل» — ساعة الراحة على أكتر من مرة في اليوم */
export function BreakCard() {
  const [b, setB] = useState<B | null>(null);
  const [at, setAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [, tick] = useState(0);
  const load = useCallback(async () => { const { data } = await sb.rpc("my_break"); setB((data as B) ?? null); setAt(Date.now()); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { const i = setInterval(() => { tick((x) => x + 1); }, 30000); const j = setInterval(load, 120000); return () => { clearInterval(i); clearInterval(j); }; }, [load]);
  if (!b?.in) return null;

  const on = !!b.on;
  const mins = on && b.since ? Math.floor((Date.now() - new Date(b.since).getTime()) / 60000) : 0;
  const since = on ? Math.floor((Date.now() - at) / 60000) : 0; // الدقايق من آخر تحميل (used_min محسوب لحد وقت التحميل)
  const leftNow = Math.max(0, (b.break_min ?? 60) - (b.used_min ?? 0) - since);
  const done = !on && leftNow <= 0;

  const go = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await sb.rpc(on ? "break_end" : "break_start");
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setB(data as B); setAt(Date.now());
  };

  return (
    <Card style={{ gap: 10, borderWidth: on ? 2 : 1, borderColor: on ? C.y : C.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: on ? C.y : C.black, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={on ? "cafe" : "cafe-outline"} size={22} color={on ? C.black : C.y} />
        </View>
        <View style={{ flex: 1 }}>
          <T b style={{ fontSize: 16 }}>{on ? `في الراحة من ${mins} دقيقة` : "ساعة الراحة"}</T>
          <T style={{ color: leftNow <= 5 ? C.red : C.mid, fontSize: 13 }}>
            {done ? "خلّصت ساعة الراحة النهارده" : `فاضل ${leftNow} دقيقة من ${b.break_min ?? 60}${b.times ? ` · خدت راحة ${b.times} مرة` : ""}`}
          </T>
        </View>
      </View>
      {!done && (
        <Pressable onPress={go} disabled={busy} style={({ pressed }) => ({ height: 52, borderRadius: 26, backgroundColor: on ? C.y : C.black, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: busy ? 0.6 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          <Ionicons name={on ? "play" : "pause"} size={20} color={on ? C.black : C.y} />
          <T b style={{ fontSize: 17, color: on ? C.black : C.y }}>{on ? "عودة للعمل" : "توقف للراحة"}</T>
        </Pressable>
      )}
      {on && <T style={{ color: C.mid, fontSize: 12 }}>لو الراحة عدّت الساعة هيتسجّل انصرافك من وقت ما بدأتها.</T>}
      <Err t={err} />
    </Card>
  );
}
