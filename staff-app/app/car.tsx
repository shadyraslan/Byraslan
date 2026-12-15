import { useCallback, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { errMsg, sb } from "@/lib/supabase";
import { Badge, Btn, Card, Chip, Err, Head, Input, Ok, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type V = { id: number; name: string; plate: string | null; oil_every: number; km: number | null; km_at: string | null; oil_km: number | null; oil_at: string | null; to_oil: number | null;
  fuel_month_l: number | null; fuel_month_amount: number | null; last_service: { at: string; note: string; km: number; amount: number | null } | null };
type Lg = { id: number; kind: string; km: number; liters: number | null; amount: number | null; note: string | null; at: string; by: string | null; trip: number | null };
const K: Record<string, [string, string]> = { fuel: ["⛽ سولار", "تموين"], oil: ["🛢️ زيت", "تغيير زيت"], service: ["🔧 صيانة", "صيانة"], km: ["🔢 عدّاد", "قراءة عدّاد"] };
const n = (x: number | null | undefined) => (x == null ? "—" : Number(x).toLocaleString("en-US"));
const d = (s: string) => new Date(s).toLocaleDateString("ar-EG", { day: "numeric", month: "numeric" });

/** عربيتي: آخر عدّاد، فاضل كام على الزيت، وتسجيل السولار والزيت والصيانة بالعدّاد */
export default function Car() {
  const ins = useSafeAreaInsets();
  const { v: pv } = useLocalSearchParams<{ v?: string }>();
  const [list, setList] = useState<V[]>([]);
  const [vid, setVid] = useState<number | null>(pv ? Number(pv) : null);
  const [logs, setLogs] = useState<Lg[]>([]);
  const [kind, setKind] = useState("fuel");
  const [km, setKm] = useState(""); const [lit, setLit] = useState(""); const [amt, setAmt] = useState(""); const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("fleet_status");
    if (error) return setErr(errMsg(error));
    const L = (data ?? []) as V[]; setList(L);
    const cur = vid && L.some((x) => x.id === vid) ? vid : L[0]?.id ?? null; setVid(cur);
    if (cur) { const r = await sb.rpc("vehicle_logs_list", { p_vehicle: cur, p_limit: 30 }); setLogs((r.data ?? []) as Lg[]); }
  }, [vid]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const v = list.find((x) => x.id === vid);

  const snap = async () => {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return setErr("اسمح للتطبيق بالكاميرا");
    const r = await ImagePicker.launchCameraAsync({ quality: 0.45 });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  };
  const save = async () => {
    if (!vid) return;
    setErr(null); setOk(null); setBusy(true);
    try {
      let path: string | null = null;
      if (photo) {
        const { data: u } = await sb.auth.getUser();
        path = `${u.user?.id}/fleet/${Date.now()}.jpg`;
        const { error: ue } = await sb.storage.from("hr").upload(path, await (await fetch(photo)).arrayBuffer(), { contentType: "image/jpeg" });
        if (ue) throw ue;
      }
      const num = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : null);
      const { error } = await sb.rpc("vehicle_log_add", { p_vehicle: vid, p_kind: kind, p_km: num(km), p_liters: num(lit), p_amount: num(amt), p_note: note.trim() || null, p_photo: path, p_trip: null });
      if (error) throw error;
      setOk(`تم تسجيل ${K[kind][1]} ✓`); setKm(""); setLit(""); setAmt(""); setNote(""); setPhoto(null); load();
    } catch (e) { setErr(errMsg(e as { message?: string })); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Head title="عربيتي" sub={v ? `${v.name}${v.plate ? ` · ${v.plate}` : ""}` : undefined} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 + ins.bottom }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {list.length > 1 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{list.map((x) => <Chip key={x.id} label={x.name} on={x.id === vid} onPress={() => setVid(x.id)} />)}</View>}
        {!list.length && <Card><T>لا توجد عربيات مسجّلة — تُضاف من الموقع (العربيات).</T></Card>}
        {v && (
          <Card style={{ backgroundColor: C.black, borderColor: C.black }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {[[n(v.km), "آخر عدّاد (كم)"], [v.to_oil == null ? "—" : v.to_oil < 0 ? `فات ${n(-v.to_oil)}` : n(v.to_oil), "متبقٍ على الزيت (كم)"], [n(v.fuel_month_l), "سولار الشهر (لتر)"]].map(([a, b], i) => (
                <View key={i} style={{ flex: 1, backgroundColor: "rgba(255,255,255,.08)", borderRadius: 14, padding: 10 }}>
                  <T b style={{ color: i === 1 && v.to_oil != null && v.to_oil < 500 ? "#ff6b6b" : C.y, fontSize: 19 }}>{a}</T><T style={{ color: "#bbb", fontSize: 11.5 }}>{b}</T>
                </View>
              ))}
            </View>
            <T style={{ color: "#bbb", fontSize: 12.5 }}>آخر تغيير زيت: {v.oil_at ? `${d(v.oil_at)} على ${n(v.oil_km)} كم` : "غير مسجّل"} · كل {n(v.oil_every)} كم</T>
            {v.last_service && <T style={{ color: "#bbb", fontSize: 12.5 }}>آخر صيانة: {v.last_service.note} ({d(v.last_service.at)})</T>}
            {v.to_oil != null && v.to_oil < 500 && <T b style={{ color: "#ff6b6b" }}>⚠️ {v.to_oil < 0 ? "ميعاد الزيت فات" : "ميعاد الزيت قرب"} — بلّغ المسؤول</T>}
          </Card>
        )}
        {v && (
          <Card>
            <T b>سجّل</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{Object.entries(K).map(([k, [l]]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}</View>
            <Input value={km} onChangeText={setKm} keyboardType="numeric" placeholder={`قراءة العدّاد الآن (كم)${v.km ? ` — آخر قراءة ${n(v.km)}` : ""}`} />
            {kind === "fuel" && <View style={{ flexDirection: "row", gap: 8 }}><Input value={lit} onChangeText={setLit} keyboardType="numeric" placeholder="لترات" style={{ flex: 1 }} /><Input value={amt} onChangeText={setAmt} keyboardType="numeric" placeholder="المبلغ ج" style={{ flex: 1 }} /></View>}
            {(kind === "oil" || kind === "service") && <Input value={amt} onChangeText={setAmt} keyboardType="numeric" placeholder="المبلغ ج (اختياري)" />}
            {kind !== "km" && <Input value={note} onChangeText={setNote} placeholder={kind === "service" ? "ما الصيانة التي تمت؟ (إجباري)" : "ملاحظة (اختياري)"} multiline />}
            <Pressable onPress={snap} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {photo ? <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: 10 }} /> : null}
              <T style={{ color: "#2563EB" }}>📷 {photo ? "صوّر مرة أخرى" : "صوّر العدّاد أو الفاتورة (اختياري)"}</T>
            </Pressable>
            <Ok t={ok} /><Err t={err} />
            <Btn y title="✓ سجّل" busy={busy} onPress={save} />
          </Card>
        )}
        {logs.length > 0 && (
          <Card>
            <T b>آخر التسجيلات</T>
            {logs.map((l) => (
              <View key={l.id} style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 6, gap: 2 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T b>{K[l.kind]?.[0] ?? l.kind}{l.liters ? ` · ${n(l.liters)} لتر` : ""}{l.amount ? ` · ${n(l.amount)} ج` : ""}</T>
                  <Badge kind="y" t={`${n(l.km)} كم`} />
                </View>
                <T style={{ color: C.mid, fontSize: 12 }}>{d(l.at)} · {l.by}{l.note ? ` · ${l.note}` : ""}</T>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
