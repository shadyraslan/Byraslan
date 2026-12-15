import { useState } from "react";
import { myPosition, spotOf, whyNot, type Spot } from "@/lib/geo";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { BlackHead, BottomBar, Btn, Card, Chip, Input, Radio, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";

export default function AddressForm() {
  const ins = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile, config, district, saveAddress, geo } = useApp();
  const old = profile.addresses.find((a) => a.id === id);
  const [label, setLabel] = useState(old?.label ?? "البيت");
  const [address, setAddress] = useState(old?.address ?? "");
  const [floor, setFloor] = useState(old?.floor ?? "");
  const [apt, setApt] = useState(old?.apt ?? "");
  const [landmark, setLandmark] = useState(old?.landmark ?? "");
  const [dId, setDId] = useState<number | null>(old?.district_id ?? district?.id ?? null);
  const d = config?.districts.find((x) => x.id === dId);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [pick, setPick] = useState(false);
  const [def, setDef] = useState(old?.is_default ?? true);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(old?.lat != null && old?.lng != null ? { lat: old.lat, lng: old.lng } : !old && geo && !geo.general && geo.lat != null && geo.lng != null ? { lat: geo.lat, lng: geo.lng } : null);
  const [pinMsg, setPinMsg] = useState(pin ? "📍 مكانك متحدد" : "");
  // المكان: بيحدد الفرع وسعر التوصيل بالمسافة، والطيار بيوصل بالظبط
  const locate = async () => {
    setPinMsg("بنحدد مكانك…");
    const p = await myPosition();
    if (!p) { setPinMsg("مقدرناش نحدد مكانك — اسمح للتطبيق بالمكان، أو اختار الفرع الأقرب ليك تحت"); setPick(true); return; }
    setPin(p);
    const s = await spotOf(p.lat, p.lng); setSpot(s);
    if (s.ok && s.district) { setDId(s.district); setPinMsg(`📍 تم تحديد مكانك · فرع ${s.branch_name} · ${s.km} كم · التوصيل ${s.fee ? money(s.fee) : "مجاني"}`); }
    else { setDId(null); setPinMsg(whyNot(s)); }
  };
  const save = () => { if (!dId) return; saveAddress({ id: old?.id, label, district_id: dId, address: address.trim(), floor: floor.trim(), apt: apt.trim(), landmark: landmark.trim(), is_default: def, lat: pin?.lat, lng: pin?.lng }); router.back(); };
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title={old ? "تعديل العنوان" : "عنوان جديد"} />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 + ins.bottom, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Card title="نوع العنوان">
          <View style={{ flexDirection: "row", gap: 8 }}>{["البيت", "الشغل", "أخرى"].map((l) => <Chip key={l} label={l} on={label === l} onPress={() => setLabel(l)} />)}</View>
        </Card>
        <Card title="مكانك">
          <Btn y title={pin ? "📍 حدّد مكاني مرة أخرى" : "📍 حدّد مكاني"} onPress={locate} />
          {!!pinMsg && <T style={{ color: spot && !spot.ok ? C.red : C.mid, fontSize: 12 }}>{pinMsg}</T>}
          {!pinMsg && d?.branch && <T style={{ color: C.mid, fontSize: 12 }}>سيصلك من فرع {d.branch_name}</T>}
          {(pick || (!pin && !dId)) && !!config?.auto_districts?.length && (
            <View style={{ gap: 6 }}>
              <T w="b" style={{ fontSize: 12 }}>أو اختار الفرع الأقرب ليك:</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{config.auto_districts.map((x) => <Chip key={x.id} label={`فرع ${x.branch_name}`} on={dId === x.id} onPress={() => setDId(x.id)} />)}</View>
            </View>
          )}
        </Card>
        <Card title="العنوان بالتفصيل">
          <Input value={address} onChangeText={setAddress} placeholder="الشارع ورقم العمارة" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Input value={floor} onChangeText={setFloor} placeholder="الدور" style={{ flex: 1 }} />
            <Input value={apt} onChangeText={setApt} placeholder="الشقة" style={{ flex: 1 }} />
          </View>
          <Input value={landmark} onChangeText={setLandmark} placeholder="علامة مميزة (بجوار / أمام ماذا)" />
          <Radio on={def} onPress={() => setDef(!def)}><T w="b">خليه العنوان الأساسي</T></Radio>
        </Card>
      </ScrollView>
      <BottomBar><Btn y title="حفظ العنوان" onPress={save} disabled={address.trim().length < 5 || !dId} style={{ flex: 1 }} /></BottomBar>
    </View>
  );
}
