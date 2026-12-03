import { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { BlackHead, IconBtn, Input, LocBar, T } from "@/lib/ui";
import { BRAND_ICON, C, tint } from "@/lib/theme";

export default function Cats() {
  const ins = useSafeAreaInsets();
  const { menu, district, config } = useApp();
  const [q, setQ] = useState("");
  // كل الأقسام بحسبة واحدة: العدد + صورة القسم (اللي اترفعت من الداشبورد، وإلا صورة حقيقية لأول منتج فيه صورة — مش كارتون)
  const all = useMemo(() => {
    const m = new Map<string, { f: string; n: number; one: NonNullable<typeof menu>[number]; photo?: string; photo2?: string }>();
    for (const it of menu ?? []) {
      const f = it.family ?? "أصناف";
      let x = m.get(f);
      if (!x) { x = { f, n: 0, one: it }; m.set(f, x); }
      x.n++;
      if (it.photo) { if (!x.photo && it.available > 0) x.photo = it.photo; if (!x.photo2) x.photo2 = it.photo; }
    }
    return [...m.values()].map((x) => ({ ...x, img: config?.fam_images?.[x.f] ?? x.photo ?? x.photo2 }));
  }, [menu, config]);
  const fams = all.filter((x) => !q.trim() || x.f.includes(q.trim()));
  const top = [...all].sort((a, b) => b.n - a.n)[0];
  const loading = !!district?.branch && menu == null;
  return (
    <View style={{ flex: 1 }}>
      <BlackHead back={false}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <IconBtn name="menu" onPress={() => router.push("/account")} />
          <IconBtn name="notifications-outline" onPress={() => router.push("/notices")} />
        </View>
        <LocBar />
        <Input dark value={q} onChangeText={setQ} placeholder="ابحث في الأقسام..." style={{ minHeight: 42 }} />
      </BlackHead>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 + ins.bottom, gap: 16 }}>
        {!district?.branch && <T style={{ color: C.mid }}>اختار منطقتك الأول من «التوصيل إلى»</T>}
        {loading && <Loading />}
        {!loading && !!district?.branch && !all.length && <T style={{ color: C.mid, textAlign: "center", marginTop: 30 }}>مفيش أقسام دلوقتي — اسحب لتحت أو جرّب تاني بعد شوية</T>}
        {top && !q && (
          <Pressable onPress={() => router.push({ pathname: "/cat/[name]", params: { name: top.f } })} style={{ backgroundColor: "#2A2000", borderRadius: 20, padding: 18, overflow: "hidden", flexDirection: "row", alignItems: "center" }}>
            {top.img ? <Image source={{ uri: top.img }} style={{ width: 84, height: 84, borderRadius: 16, backgroundColor: C.white, marginLeft: 12 }} resizeMode="contain" /> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ alignSelf: "flex-start", backgroundColor: C.y, borderRadius: 10, paddingHorizontal: 8 }}><T w="x" style={{ fontSize: 10.5 }}>⭐ الأكثر طلباً</T></View>
              <T w="x" style={{ color: C.white, fontSize: 19 }}>{top.f}</T>
              <T style={{ color: "#BBB", fontSize: 12 }}>{top.n} منتج طازج يومياً</T>
            </View>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: C.y, alignItems: "center", justifyContent: "center" }}><Ionicons name="chevron-back" size={18} color={C.black} /></View>
          </Pressable>
        )}
        {!!all.length && <T w="x" style={{ fontSize: 16 }}>كل الأقسام</T>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {fams.map(({ f, n, one, img: im }) => {
            return (
              <Pressable key={f} onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f } })} style={{ width: "47.5%", backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.border, overflow: "hidden" }}>
                <View style={{ height: 110, backgroundColor: im ? C.white : tint(f, one?.color), alignItems: "center", justifyContent: "center", padding: 10 }}>
                  {im ? <Image source={{ uri: im }} style={{ width: "100%", height: "100%" }} resizeMode="contain" /> : <Text style={{ fontSize: 50 }}>{one?.icon || BRAND_ICON[one?.brand ?? ""] || "🛒"}</Text>}
                  <View style={{ position: "absolute", top: 8, left: 8, backgroundColor: C.y, borderRadius: 9, paddingHorizontal: 7 }}><T w="x" style={{ fontSize: 10.5 }}>{n}</T></View>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 10 }}>
                  <T w="x" style={{ fontSize: 13, flex: 1 }} numberOfLines={1}>{f}</T>
                  <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: C.black, alignItems: "center", justifyContent: "center" }}><Ionicons name="chevron-back" size={14} color={C.white} /></View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

// شكل مؤقت لحد ما الأقسام توصل (بدل صفحة فاضية)
function Loading() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ height: 120, borderRadius: 20, backgroundColor: "#ECECEC" }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {Array.from({ length: 6 }).map((_, i) => <View key={i} style={{ width: "47.5%", height: 150, borderRadius: 18, backgroundColor: "#ECECEC" }} />)}
      </View>
      <T style={{ color: C.mid, textAlign: "center", fontSize: 12.5 }}>بنجهّز الأقسام…</T>
    </View>
  );
}
