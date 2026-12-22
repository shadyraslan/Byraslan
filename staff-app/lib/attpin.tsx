import { useEffect, useState } from "react";
import { View } from "react-native";
import { sb, errMsg } from "./supabase";
import { Btn, Card, Err, Input, Ok, T } from "./ui";
import { C } from "./theme";

/** الرقم السري للحضور من موبايل زميل — بيظهر في الرئيسية لحد ما الموظف يعمله */
export function AttPinCard({ force = false, onDone }: { force?: boolean; onDone?: () => void }) {
  const [set, setSet] = useState<boolean | null>(null);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { sb.rpc("my_att_pin").then(({ data }) => setSet(!!(data as { set: boolean } | null)?.set)); }, []);
  if (set === null || (set && !force && !ok)) return null;
  if (ok) return <Card><Ok t="الرقم السري اتحفظ ✅ — لو موبايلك فصل، سجّل من موبايل أي زميل بيه" /></Card>;

  const save = async () => {
    setErr(null);
    if (!/^\d{4}$/.test(a)) return setErr("اكتب ٤ أرقام");
    if (a !== b) return setErr("الرقمين مش زي بعض");
    setBusy(true);
    const { error } = await sb.rpc("set_att_pin", { p_pin: a });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setOk(true); onDone?.();
  };
  const box = (v: string, s: (t: string) => void, ph: string) => (
    <Input value={v} onChangeText={(t) => s(t.replace(/\D/g, "").slice(0, 4))} placeholder={ph} keyboardType="number-pad" secureTextEntry maxLength={4} style={{ flex: 1, textAlign: "center", fontSize: 20, letterSpacing: 8 }} />
  );
  return (
    <Card style={{ gap: 10, borderWidth: 2, borderColor: C.y }}>
      <T b style={{ fontSize: 16 }}>🔐 اعمل رقمك السري للحضور</T>
      <T style={{ color: C.mid, fontSize: 13 }}>لو موبايلك فصل أو مش معاك، تقدر تسجّل حضور وانصراف من موبايل أي زميل بالرقم ده وسيلفي. محدش يعرفه غيرك.</T>
      <View style={{ flexDirection: "row", gap: 10 }}>{box(a, setA, "الرقم")}{box(b, setB, "تاني")}</View>
      <Err t={err} />
      <Btn y title="احفظ الرقم السري" onPress={save} busy={busy} />
    </Card>
  );
}
