import { useEffect, useState } from "react";
import { I18nManager, Platform } from "react-native";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import * as Notifications from "expo-notifications";
import { sb } from "@/lib/supabase";
import { C } from "@/lib/theme";
import { syncFence } from "@/lib/fence";
import { ForceUpdate } from "@/lib/forceupdate";

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export default function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const seg = useSegments();
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  // الضغط على الإشعار: نستنى لحد ما الدخول يجهز وبعدين نفتح الشاشة اللي الإشعار تبعها
  // على الويب (نسخة الآيفون /m) مفيش إشعارات — الهوك ده بيوقع الصفحة هناك
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const resp = Platform.OS === "web" ? null : Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!resp || !session) return;
    const d = (resp.notification.request.content.data ?? {}) as Record<string, unknown>;
    const to = d.todo ? "/todo" : "/messages";
    const id = setTimeout(() => router.push(to), 50);
    Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
    return () => clearTimeout(id);
  }, [resp, session]);
  useEffect(() => {
    if (session === undefined) return;
    const atLogin = seg[0] === "login";
    if (!session && !atLogin) router.replace("/login");
    if (session && atLogin) router.replace("/");
  }, [session, seg]);
  // الانصراف الأوتوماتيك: كل ما التطبيق يفتح، اتأكد إن المراقبة ماشية لو الموظف حاضر
  useEffect(() => { if (session) syncFence(false); }, [session]);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ForceUpdate name="byraslan-staff" note="وبعد التسطيب افتح التطبيق على طول عشان حضورك يفضل شغال (عندك ساعة)." onNeed={() => { if (session) sb.rpc("att_update_grace").then(() => {}, () => {}); }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.off } }} />
      </ForceUpdate>
    </SafeAreaProvider>
  );
}
