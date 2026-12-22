import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { sb, errMsg } from "./supabase";
import { Card, Err, T } from "./ui";
import { C } from "./theme";

type S = { due: boolean; at?: string; answer?: "out" | "overtime" | null; remote?: boolean; auto_at?: string | null };
const hm = (s?: string | null) => (s ? new Date(s).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }) : "");

/** بعد ٩ ساعات من الحضور: «انصرف» ولا «شغال وقت إضافي» */
export function ShiftEndCard() {
  const [s, setS] = useState<S | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const { data } = await sb.rpc("my_shift_end"); setS((data as S) ?? null); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!s?.due) return null;

  if (s.answer === "overtime") return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Ionicons name="time" size={22} color={C.black} />
      <T style={{ flex: 1, fontSize: 13.5 }}>إنت شغال وقت إضافي — سجّل انصرافك لما تخلّص. الإضافي بيتحسب بعد تأكيد الموارد البشرية.</T>
    </Card>
  );

  const overtime = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await sb.rpc("shift_end_answer", { p_answer: "overtime" });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setS(data as S);
  };
  const out = async () => {
    await sb.rpc("shift_end_answer", { p_answer: "out" });
    router.push({ pathname: "/punch", params: { kind: "out" } });
  };

  return (
    <Card style={{ gap: 10, borderWidth: 2, borderColor: C.y }}>
      <T b style={{ fontSize: 17 }}>⏰ ورديتك خلصت{s.at ? ` (${hm(s.at)})` : ""}</T>
      <T style={{ color: C.mid, fontSize: 13 }}>
        {s.remote && s.auto_at ? `لو ما اخترتش لحد ${hm(s.auto_at)}، هيتسجّل انصرافك أوتوماتيك الساعة ${hm(s.at)} (٩ ساعات).` : "انصرف دلوقتي، ولا إنت شغال وقت إضافي؟"}
      </T>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable onPress={out} style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: C.black, alignItems: "center", justifyContent: "center" }}>
          <T b style={{ color: C.y, fontSize: 16 }}>انصرف</T>
        </Pressable>
        <Pressable onPress={overtime} disabled={busy} style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: C.y, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}>
          <T b style={{ color: C.black, fontSize: 16 }}>شغال وقت إضافي</T>
        </Pressable>
      </View>
      <Err t={err} />
    </Card>
  );
}
