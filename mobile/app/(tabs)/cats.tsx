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
    return [...m.values()].map((x) => ({ ...x, cat: !!config?.fam_images?.[x.f], img: config?.fam_images?.[x.f] ?? x.photo ?? x.photo2 }));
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
          <Pressable onPress={() => router.push({ pathname: "/cat/[name]", params: { name: top.f } })} style={{ borderRadius: 22, overflow: "hidden", aspectRatio: 16 / 10, backgroundColor: top.img ? C.white : "#2A2000" }}>
            {top.img ? <Image source={{ uri: top.img }} style={{ position: "absolute", width: "100%", height: "100%" }} resizeMode={top.cat ? "cover" : "contain"} /> : null}
            <View style={{ position: "absolute", top: 12, right: 12, backgroundColor: C.y, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 2 }}><T w="x" style={{ fontSize: 11 }}>⭐ الأكثر طلباً</T></View>
            <Strip name={top.f} n={top.n} big />
          </Pressable>
        )}
        {!!all.length && <T w="x" style={{ fontSize: 16 }}>كل الأقسام</T>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {fams.map(({ f, n, one, img: im, cat }) => (
            // الصورة واخدة المربع كله، وعليها شريط شفاف فيه اسم القسم والسهم
            <Pressable key={f} onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f } })} style={{ width: "47.5%", aspectRatio: 1, borderRadius: 20, overflow: "hidden", backgroundColor: im ? C.white : tint(f, one?.color), alignItems: "center", justifyContent: "center" }}>
              {im ? <Image source={{ uri: im }} style={cat ? { position: "absolute", width: "100%", height: "100%" } : { position: "absolute", top: 12, left: 12, right: 12, bottom: 52 }} resizeMode={cat ? "cover" : "contain"} />
                : <Text style={{ fontSize: 56, marginBottom: 40 }}>{one?.icon || BRAND_ICON[one?.brand ?? ""] || "🛒"}</Text>}
              <Strip name={f} n={n} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

// شكل مؤقت لحد ما الأقسام توصل (بدل صفحة فاضية)
function Loading() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ aspectRatio: 16 / 10, borderRadius: 22, backgroundColor: "#ECECEC" }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {Array.from({ length: 6 }).map((_, i) => <View key={i} style={{ width: "47.5%", aspectRatio: 1, borderRadius: 20, backgroundColor: "#ECECEC" }} />)}
      </View>
      <T style={{ color: C.mid, textAlign: "center", fontSize: 12.5 }}>بنجهّز الأقسام…</T>
    </View>
  );
}

function Strip({ name, n, big }: { name: string; n: number; big?: boolean }) {
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "rgba(18,18,18,0.55)", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: big ? 16 : 11, paddingVertical: big ? 12 : 9 }}>
      <View style={{ flex: 1 }}>
        <T w="x" style={{ color: C.white, fontSize: big ? 18 : 13.5 }} numberOfLines={1}>{name}</T>
        <T style={{ color: "#DDD", fontSize: big ? 12 : 10.5 }}>{n} منتج</T>
      </View>
      <View style={{ width: big ? 34 : 26, height: big ? 34 : 26, borderRadius: big ? 11 : 9, backgroundColor: C.y, alignItems: "center", justifyContent: "center" }}><Ionicons name="chevron-back" size={big ? 18 : 15} color={C.black} /></View>
    </View>
  );
}
