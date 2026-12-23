import { useEffect, useState } from "react";
import { I18nManager } from "react-native";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import { sb } from "@/lib/supabase";
import { C } from "@/lib/theme";
import { registerPush } from "@/lib/push";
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
  useEffect(() => {
    if (session === undefined) return;
    const atLogin = seg[0] === "login";
    if (!session && !atLogin) router.replace("/login");
    if (session && atLogin) router.replace("/");
    if (session) registerPush();
  }, [session, seg]);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ForceUpdate name="byraslan-founder"><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} /></ForceUpdate>
    </SafeAreaProvider>
  );
}
