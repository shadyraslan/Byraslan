import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as Device from "expo-device";
import { Ionicons } from "@expo/vector-icons";
import { sb, errMsg } from "@/lib/supabase";
import { Badge, Btn, Card, Chip, Err, Head, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type P = { id: string; name: string; job: string | null; loc: string | null; pin: boolean };

/** حضور/انصراف لزميل موبايله فاصل: يختار اسمه + رقمه السري + سيلفي. الحساب المفتوح ما بيتغيّرش. */
export default function Buddy() {
  const ins = useSafeAreaInsets();
  const [kind, setKind] = useState<"in" | "out">("in");
  const [list, setList] = useState<P[]>([]);
  const [q, setQ] = useState("");
  const [who, setWho] = useState<P | null>(null);
  const [pin, setPin] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [pos, setPos] = useState<Location.LocationObject | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; status: string; flags: string[] } | null>(null);

  useEffect(() => { sb.rpc("buddy_list").then(({ data, error }) => (error ? setErr(errMsg(error)) : setList((data as P[]) ?? []))); }, []);
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setErr("لازم إذن الموقع");
      try { const last = await Location.getLastKnownPositionAsync({ maxAge: 180000, requiredAccuracy: 300 }); if (last) setPos(last); } catch { /* */ }
      try { setPos(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })); } catch { /* */ }
    })();
  }, []);

  const shown = useMemo(() => list.filter((p) => !q.trim() || p.name.includes(q.trim())).slice(0, 40), [list, q]);

  const selfie = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setErr("لازم تسمح بالكاميرا");
    const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.35 });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  };

  const send = async () => {
    setErr(null);
    if (!who) return setErr("اختار اسم زميلك");
    if (!/^\d{4}$/.test(pin)) return setErr("زميلك يكتب رقمه السري (٤ أرقام)");
    if (!photo) return setErr("صوّر زميلك سيلفي");
    if (!pos) return setErr("لسه بيحدد الموقع…");
    setBusy(true);
    try {
      const { data: u } = await sb.auth.getUser();
      const path = `${u.user?.id}/buddy-${new Date().toISOString().slice(0, 10)}-${Date.now()}.jpg`;
      const bytes = await (await fetch(photo)).arrayBuffer();
      const { error: ue } = await sb.storage.from("hr").upload(path, bytes, { contentType: "image/jpeg" });
      if (ue) throw ue;
      const { data, error } = await sb.rpc("buddy_punch", {
        p_user: who.id, p_pin: pin, p_kind: kind, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_acc: pos.coords.accuracy ?? null,
        p_selfie: path, p_model: `${Device.manufacturer ?? ""} ${Device.modelName ?? ""}`.trim(),
      });
      if (error) throw error;
      const r = data as { error?: string; name: string; status: string; flags: string[] };
      if (r.error) { setPin(""); throw new Error(r.error); }
      setDone(r);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };

  if (done) return (
    <View style={{ flex: 1 }}>
      <Head title="تم" back={false} />
      <View style={{ padding: 22, gap: 14 }}>
        <Card style={{ alignItems: "center", paddingVertical: 28 }}>
          <T style={{ fontSize: 60, textAlign: "center" }}>{done.status === "ok" ? "✅" : "⏳"}</T>
          <T b style={{ fontSize: 20, textAlign: "center" }}>{kind === "out" ? "اتسجّل انصراف" : "اتسجّل حضور"} {done.name}</T>
          {done.flags.map((f) => <Badge key={f} kind="wait" t={f} />)}
        </Card>
        <Btn title="تمام" onPress={() => router.replace("/")} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Head title="سجّل لزميل" sub="لزميل موبايله فاصل أو مش معاه" />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 + ins.bottom }} keyboardShouldPersistTaps="handled">
        <Err t={err} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="حضور" on={kind === "in"} onPress={() => setKind("in")} />
          <Chip label="انصراف" on={kind === "out"} onPress={() => setKind("out")} />
        </View>

        <Card style={{ gap: 8 }}>
          <T b>١. اسم زميلك</T>
          {who ? (
            <Pressable onPress={() => { setWho(null); setPin(""); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.y }}>
              <Ionicons name="person" size={20} color={C.black} />
              <View style={{ flex: 1 }}><T b style={{ color: C.black }}>{who.name}</T>{!!who.job && <T style={{ color: C.black, fontSize: 12.5 }}>{who.job}</T>}</View>
              <T style={{ color: C.black, fontSize: 12.5 }}>غيّر</T>
            </Pressable>
          ) : (
            <>
              <Input value={q} onChangeText={setQ} placeholder="اكتب اسمه" />
              {shown.map((p) => (
                <Pressable key={p.id} onPress={() => p.pin ? setWho(p) : setErr(`${p.name} لسه ما عملش رقم سري — يعمله من تطبيقه أول ما موبايله يشتغل`)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, opacity: p.pin ? 1 : 0.45 }}>
                  <View style={{ flex: 1 }}><T b>{p.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{[p.job, p.loc].filter(Boolean).join(" · ")}</T></View>
                  {!p.pin && <T style={{ color: C.mid, fontSize: 11.5 }}>مالوش رقم سري</T>}
                </Pressable>
              ))}
            </>
          )}
        </Card>

        {who && (
          <Card style={{ gap: 8 }}>
            <T b>٢. زميلك يكتب رقمه السري</T>
            <Input value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, "").slice(0, 4))} placeholder="••••" keyboardType="number-pad" secureTextEntry maxLength={4} style={{ textAlign: "center", fontSize: 24, letterSpacing: 12 }} />
          </Card>
        )}

        {who && (
          <Card style={{ gap: 8 }}>
            <T b>٣. سيلفي لزميلك</T>
            {photo && <Image source={{ uri: photo }} style={{ width: 120, height: 120, borderRadius: 60, alignSelf: "center" }} />}
            <Btn outline title={photo ? "صوّره تاني" : "صوّره سيلفي"} onPress={selfie} />
          </Card>
        )}

        {who && <Btn y title={kind === "out" ? `سجّل انصراف ${who.name}` : `سجّل حضور ${who.name}`} onPress={send} busy={busy} disabled={!pos || !photo || pin.length !== 4} />}
        <T style={{ color: C.mid, fontSize: 12.5, textAlign: "center" }}>التسجيل بيتكتب عليه إنه من موبايلك، وزميلك بتوصله رسالة بيه.</T>
      </ScrollView>
    </View>
  );
}
