import { useEffect, useState, type ReactNode } from "react";
import { AppState, Linking, Pressable, Text, View } from "react-native";

const SITE = "https://byraslan.vercel.app";
/** رقم النسخة دي (بيتحط وقت البناء على GitHub) — لو مش موجود يبقى مفيش فحص */
const BUILD = Number(process.env.EXPO_PUBLIC_BUILD || 0);

/** تحديث إجباري: لو فيه نسخة أحدث على صفحة التحميل، التطبيق بيقفل لحد ما يتحدّث */
export function ForceUpdate({ name, children, onNeed, note }: { name: string; children: ReactNode; onNeed?: () => void; note?: string }) {
  const [latest, setLatest] = useState(0);
  useEffect(() => {
    if (!BUILD) return;
    const check = () => fetch(`${SITE}/dl/${name}.build?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : "0")).then((t) => { const n = Number(String(t).trim()) || 0; setLatest(n); }).catch(() => {});
    check();
    const s = AppState.addEventListener("change", (st) => { if (st === "active") check(); });
    return () => s.remove();
  }, [name]);
  const need = !!BUILD && latest > BUILD;
  useEffect(() => { if (need) onNeed?.(); }, [need]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!need) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: "#0D0D0D", alignItems: "center", justifyContent: "center", padding: 28, gap: 16 }}>
      <Text style={{ fontSize: 44 }}>⬇️</Text>
      <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: "center" }}>لازم تحدّث التطبيق</Text>
      <Text style={{ color: "#bbb", fontSize: 15, textAlign: "center", lineHeight: 24 }}>فيه نسخة جديدة. حمّلها وسطّبها فوق دي (من غير ما تمسح القديمة){note ? `، ${note}` : "."}</Text>
      <Pressable onPress={() => Linking.openURL(`${SITE}/dl/${name}.apk`)} style={{ backgroundColor: "#F2B705", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, minWidth: 220, alignItems: "center" }}>
        <Text style={{ color: "#000", fontSize: 16, fontWeight: "800" }}>حمّل النسخة الجديدة</Text>
      </Pressable>
      <Text style={{ color: "#777", fontSize: 12 }}>نسختك {BUILD} · الجديدة {latest}</Text>
    </View>
  );
}
