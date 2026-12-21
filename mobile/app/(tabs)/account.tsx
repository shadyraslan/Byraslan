import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "@/lib/store";
import { apiPost, errMsg } from "@/lib/api";
import type { Me } from "@/lib/types";
import { C } from "@/lib/theme";
import { Btn, Card, Err, H1, Input, Screen, T } from "@/lib/ui";

export default function Account() {
  const { me, session, refreshMe, signOut } = useApp();
  const [name, setName] = useState(me?.name ?? "");
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (me === undefined) return null;
  if (!session) return <Screen><H1 title="حسابي" /><Card><T style={{ color: C.sub, marginBottom: 12 }}>سجّل عشان تتابع طلباتك وتحفظ عناوينك</T><Btn title="تسجيل الدخول" onPress={() => router.push("/login")} /></Card></Screen>;

  const saveName = async () => {
    setErr(null);
    try {
      await apiPost("/api/rpc/app_save_name", { p_name: name }, true);
      setOk(true);
      refreshMe();
    } catch (e) { setErr(errMsg(e)); }
  };

  const removeAddress = (a: Me["addresses"][number]) => {
    Alert.alert("تشيل العنوان ده؟", a.address, [
      { text: "لا" },
      { text: "شيله", style: "destructive", onPress: async () => { try { await apiPost("/api/rpc/app_remove_address", { p_id: a.id }, true); refreshMe(); } catch (e) { Alert.alert("خطأ", errMsg(e)); } } },
    ]);
  };

  const requestDelete = () => {
    Alert.alert("مسح الحساب", "هنمسح حسابك وبياناتك خلال 48 ساعة. متأكد؟", [
      { text: "لا" },
      { text: "امسح", style: "destructive", onPress: async () => { try { await apiPost("/api/rpc/app_request_delete", {}, true); await signOut(); } catch (e) { Alert.alert("خطأ", errMsg(e)); } } },
    ]);
  };

  return (
    <Screen>
      <H1 title="حسابي" />
      <Card>
        <View style={{ gap: 10 }}>
          <T w="b">الاسم</T>
          <Input value={name} onChangeText={(v) => { setName(v); setOk(false); }} placeholder="اسمك" />
          <Btn kind="sec" title={ok ? "اتحفظ ✓" : "حفظ"} onPress={saveName} />
        </View>
      </Card>
      <Card>
        <T w="b" style={{ marginBottom: 10 }}>عناويني</T>
        {(!me?.addresses?.length) && <T style={{ color: C.sub }}>مفيش عناوين</T>}
        {me?.addresses?.map((a) => (
          <View key={a.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line, flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T w="b">{a.label}{a.is_default ? "  (أساسي)" : ""}</T>
              <T style={{ color: C.sub, fontSize: 13 }}>{[a.area, a.address].filter(Boolean).join(" — ")}</T>
            </View>
            <View style={{ gap: 8, alignItems: "flex-start" }}>
              <Pressable onPress={() => router.push({ pathname: "/address", params: { id: a.id } })}><T w="b">عدّل</T></Pressable>
              <Pressable onPress={() => removeAddress(a)}><T w="b" style={{ color: C.bad }}>شيل</T></Pressable>
            </View>
          </View>
        ))}
        <View style={{ marginTop: 10 }}><Btn kind="sec" title="+ عنوان جديد" onPress={() => router.push("/address")} /></View>
      </Card>
      <View style={{ gap: 14, marginTop: 4 }}>
        <Btn kind="sec" title="خروج" onPress={() => signOut()} />
        <Pressable onPress={requestDelete}>
          <T style={{ color: C.dim, textAlign: "center", fontSize: 12, textDecorationLine: "underline" }}>طلب مسح الحساب والبيانات</T>
        </Pressable>
      </View>
      <Err msg={err} />
    </Screen>
  );
}
