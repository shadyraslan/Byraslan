import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { BlackHead, Btn, Card, Radio, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";

// مكان التوصيل: الموبايل بيحدد المكان → أقرب فرع وسعر التوصيل بالمسافة. أو عنوان محفوظ. أو الأسعار العامة.
export default function Loc() {
  const ins = useSafeAreaInsets();
  const { config, district, setDistrict, profile, saveAddress, removeAddress, geo, locate, locating, goGeneral } = useApp();
  const back = () => { if (router.canGoBack()) router.back(); else router.replace("/"); };
  const useMine = async () => { const g = await locate(); if (!g.general) back(); };
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title="مكان التوصيل" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 + ins.bottom, gap: 12 }}>
        <Card title="مكانك دلوقتي">
          <T style={{ color: C.mid, fontSize: 12.5 }}>بنختار أقرب فرع ليك لوحدنا، وسعر التوصيل على حسب المسافة.</T>
          <Btn y title={locating ? "بنحدد مكانك…" : "📍 استخدم مكاني الحالي"} onPress={useMine} disabled={locating} />
          {geo && !geo.general && district && <T w="b" style={{ fontSize: 12.5 }}>✓ فرع {district.branch_name} · {geo.km} كم · التوصيل {geo.fee ? money(geo.fee) : "مجاني"}</T>}
          {geo?.general && !!geo.msg && <T style={{ color: C.red, fontSize: 12.5 }}>{geo.msg}</T>}
        </Card>
        <Card title="عناوين محفوظة" right={<T w="b" style={{ color: C.mid, fontSize: 12 }} onPress={() => router.push("/address")}>+ إضافة عنوان</T>}>
          {!profile.addresses.length && <T style={{ color: C.mid, fontSize: 12.5 }}>لسه مفيش عناوين — ضيف عنوانك عشان تطلب أسرع.</T>}
          {profile.addresses.map((a) => {
            const d = config?.districts.find((x) => x.id === a.district_id);
            return (
              <Radio key={a.id} on={district?.id === a.district_id && a.is_default} onPress={() => { saveAddress({ ...a, is_default: true }); back(); }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: C.off, alignItems: "center", justifyContent: "center" }}><Ionicons name={a.label === "الشغل" ? "briefcase-outline" : "home-outline"} size={17} color={C.black} /></View>
                  <View style={{ flex: 1 }}>
                    <T w="x" style={{ fontSize: 13 }}>{a.label}{d?.branch_name ? ` — فرع ${d.branch_name}` : ""}</T>
                    <T style={{ color: C.mid, fontSize: 11.5 }} numberOfLines={1}>{a.address}</T>
                    <View style={{ flexDirection: "row", gap: 14 }}>
                      <T w="b" style={{ fontSize: 11.5, color: C.yDark }} onPress={() => router.push({ pathname: "/address", params: { id: a.id } })}>تعديل</T>
                      <T w="b" style={{ fontSize: 11.5, color: C.red }} onPress={() => removeAddress(a.id)}>شيل</T>
                    </View>
                  </View>
                </View>
              </Radio>
            );
          })}
        </Card>
        {!!config?.auto_districts?.length && (
          <Card title="أو اتفرّج على أسعار فرع">
            <T style={{ color: C.mid, fontSize: 12 }}>من غير ما تحدد مكانك — المكان بيتطلب منك وقت الطلب.</T>
            {config.auto_districts.map((d) => (
              <Pressable key={d.id} onPress={() => { setDistrict(d.id); goGeneral(undefined, d.id); back(); }} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1.5, borderColor: district?.id === d.id && geo?.general ? C.black : C.border, backgroundColor: district?.id === d.id && geo?.general ? C.ySoft : C.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11 }}>
                <T w="x" style={{ fontSize: 13.5 }}>فرع {d.branch_name}</T>
                <T style={{ color: C.mid, fontSize: 11.5 }}>{d.city ?? ""}</T>
              </Pressable>
            ))}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
