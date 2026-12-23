import { useEffect } from "react";
import { I18nManager, Platform } from "react-native";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { useFonts, Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold } from "@expo-google-fonts/cairo";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider } from "@/lib/store";
import { C } from "@/lib/theme";
import { ForceUpdate } from "@/lib/forceupdate";

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
// نسخة الويب: الصفحة عربي من اليمين للشمال، وعلى الكمبيوتر بتظهر بعرض موبايل في النص
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.documentElement.dir = "rtl"; document.documentElement.lang = "ar"; document.title = "باي رسلان";
  const st = document.createElement("style");
  st.textContent = "html,body{background:#111}#root{max-width:480px;margin:0 auto;min-height:100dvh;background:#fff;box-shadow:0 0 40px rgba(0,0,0,.4)}";
  document.head.appendChild(st);
}
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [loaded] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold });
  useEffect(() => { if (loaded) SplashScreen.hideAsync().catch(() => {}); }, [loaded]);
  useEffect(() => {
    if (Platform.OS === "web") return; // نسخة الويب: مفيش إشعارات موبايل
    const s = Notifications.addNotificationResponseReceivedListener((r) => {
      const d = r.notification.request.content.data as { token?: string; notice?: number; ticket?: string } | undefined;
      if (d?.ticket) router.push(`/chat/${d.ticket}`);
      else if (d?.token) router.push(`/order/${d.token}`);
      else if (d?.notice) router.push("/notices");
    });
    return () => s.remove();
  }, []);
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="light" />
        <ForceUpdate name="byraslan">
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.off }, animation: "slide_from_left" }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ animation: "fade" }} />
          <Stack.Screen name="done/[token]" options={{ animation: "fade", gestureEnabled: false }} />
        </Stack>
        </ForceUpdate>
      </AppProvider>
    </SafeAreaProvider>
  );
}
