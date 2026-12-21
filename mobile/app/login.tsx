import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  Image,
  StyleSheet,
  Pressable,
} from "react-native";
import { router } from "expo-router";
import { apiPost, errMsg, setToken } from "@/lib/api";
import { useApp } from "@/lib/store";
import { Btn, Err, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";

export default function Login() {
  const { refreshMe, config, setSessionToken } = useApp();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const send = async () => {
    setErr(null);
    const d = phone.replace(/\D/g, "");
    if (!/^0?1[0125]\d{8}$/.test(d)) return setErr("اكتب رقم موبايل مصري صحيح");
    setBusy(true);
    try {
      const res = await apiPost<{ ok: boolean; dev_code?: string }>("/api/auth/send-otp", { phone: d });
      if (res?.dev_code) setDevCode(res.dev_code);
      setSent(true);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setErr(null);
    setBusy(true);
    try {
      const res = await apiPost<{ token: string }>("/api/auth/verify-otp", { phone, token: code.trim() });
      if (!res?.token) throw new Error("حصل مشكلة — جرّب تاني");
      await setToken(res.token);
      await setSessionToken(res.token);
      await refreshMe();
      router.back();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    setErr(null);
    const d = phone.replace(/\D/g, "");
    if (!/^0?1[0125]\d{8}$/.test(d)) return setErr("اكتب أي رقم موبايل مصري صحيح الأول");
    setBusy(true);
    try {
      const res = await apiPost<{ token: string }>("/api/rpc/app_test_login", { p_phone: d });
      if (!res?.token) throw new Error("حصل مشكلة — جرّب تاني");
      await setToken(res.token);
      await setSessionToken(res.token);
      await refreshMe();
      router.back();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={s.flex}
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={s.header}>
          <View style={s.logoWrap}>
            <Image
              source={require("../assets/icon.png")}
              style={s.logo}
              resizeMode="contain"
            />
          </View>
          <T w="x" style={s.brand}>باي رسلان</T>
          <T style={s.tagline}>أسرع توصيل في المنطقة</T>
        </View>

        {/* Card */}
        <View style={s.card}>
          {!sent ? (
            <>
              <View style={s.cardHeader}>
                <T w="b" style={s.cardTitle}>تسجيل الدخول</T>
                <T style={s.cardSub}>هنبعتلك كود تحقق على موبايلك</T>
              </View>

              <View style={s.inputWrap}>
                <T w="m" style={s.label}>رقم الموبايل</T>
                <Input
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="01xxxxxxxxx"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoFocus
                  style={s.phoneInput}
                />
              </View>

              <Btn title="ابعت الكود" onPress={send} busy={busy} />

              {config?.test_mode && process.env.EXPO_PUBLIC_ALLOW_TEST_LOGIN === "1" && (
                <Btn
                  kind="sec"
                  title="دخول تجريبي بدون كود"
                  onPress={skip}
                  busy={busy}
                />
              )}
            </>
          ) : (
            <>
              <Pressable onPress={() => { setSent(false); setCode(""); setErr(null); setDevCode(null); }} style={s.backBtn}>
                <T style={s.backTxt}>→ رجوع</T>
              </Pressable>

              <View style={s.cardHeader}>
                <T w="b" style={s.cardTitle}>أدخل الكود</T>
                <T style={s.cardSub}>بعتنا كود لـ {phone}</T>
                {devCode ? <T style={s.devCode}>كود تجريبي: {devCode}</T> : null}
              </View>

              <View style={s.inputWrap}>
                <T w="m" style={s.label}>كود التحقق</T>
                <Input
                  value={code}
                  onChangeText={setCode}
                  placeholder="------"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoFocus
                  style={s.codeInput}
                />
              </View>

              <Btn title="دخول" onPress={verify} busy={busy} />

              <Pressable onPress={send} disabled={busy} style={s.resend}>
                <T style={s.resendTxt}>ماوصلكش؟ </T>
                <T w="b" style={s.resendLink}>ابعت تاني</T>
              </Pressable>
            </>
          )}

          <Err msg={err} />
        </View>

        <T style={s.note}>بتسجيل الدخول أنت موافق على شروط الخدمة</T>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 64, paddingBottom: 40 },
  header: { alignItems: "center", marginBottom: 36 },
  logoWrap: { width: 100, height: 100, borderRadius: 28, overflow: "hidden", marginBottom: 16 },
  logo: { width: "100%", height: "100%" },
  brand: { fontSize: 30, color: C.text, marginBottom: 6, textAlign: "center" },
  tagline: { fontSize: 14, color: C.sub, textAlign: "center" },
  card: { backgroundColor: C.surface, borderRadius: 20, padding: 24, gap: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  cardHeader: { gap: 4, marginBottom: 4 },
  cardTitle: { fontSize: 20, color: C.text, textAlign: "right" },
  cardSub: { fontSize: 13, color: C.sub, textAlign: "right" },
  inputWrap: { gap: 6 },
  label: { fontSize: 13, color: C.sub, textAlign: "right" },
  phoneInput: { letterSpacing: 1.5, fontSize: 18 },
  codeInput: { letterSpacing: 10, fontSize: 22, textAlign: "center" },
  backBtn: { alignSelf: "flex-start" },
  backTxt: { color: C.sub, fontSize: 14 },
  resend: { flexDirection: "row-reverse", justifyContent: "center", alignItems: "center", paddingVertical: 4 },
  resendTxt: { fontSize: 13, color: C.sub },
  resendLink: { fontSize: 13, color: C.text },
  note: { fontSize: 11, color: C.dim, textAlign: "center", marginTop: 24 },
  devCode: { fontSize: 13, color: C.brand, textAlign: "right", marginTop: 6 },
});
