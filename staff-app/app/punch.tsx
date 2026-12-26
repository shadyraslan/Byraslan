import { useEffect, useState } from "react";
import { AppState, Image, Platform, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as Application from "expo-application";
import * as Device from "expo-device";
import { askAlways, hasAlways, syncFence } from "@/lib/fence";
import { errMsg, sb } from "@/lib/supabase";
import { useHome } from "@/lib/home";
import { Badge, Btn, Card, Err, Head, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";

async function deviceId() {
  // المتصفح (آيفون / أندرويد قديم أقل من ٧): رقم ثابت محفوظ في المتصفح بدل «unknown» عشان قاعدة «موبايل واحد» تشتغل
  if (Platform.OS === "web") {
    try {
      let id = localStorage.getItem("br_device");
      if (!id) { id = "web-" + (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`); localStorage.setItem("br_device", id); }
      return id;
    } catch { return "unknown"; }
  }
  try { return Platform.OS === "android" ? Application.getAndroidId() : (await Application.getIosIdForVendorAsync()) ?? "ios"; } catch { return "unknown"; }
}

export default function Punch() {
  const ins = useSafeAreaInsets();
  const { kind } = useLocalSearchParams<{ kind: "in" | "out" }>();
  const { h } = useHome();
  const [pos, setPos] = useState<Location.LocationObject | null>(null);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [report, setReport] = useState("");
  const [needReceipt, setNeedReceipt] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [always, setAlways] = useState<boolean | null>(null);
  const needAlways = kind !== "out" && Platform.OS !== "web";
  useEffect(() => { if (needAlways) hasAlways().then(setAlways); }, [needAlways]);
  useEffect(() => { const sub = AppState.addEventListener("change", (st) => { if (st === "active" && needAlways) hasAlways().then(setAlways); }); return () => sub.remove(); }, [needAlways]);
  const [done, setDone] = useState<{ status: string; flags: string[]; loc: string | null; distance: number | null } | null>(null);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return setLocErr("يجب أن تسمح للتطبيق بالوصول للموقع لتسجّل");
      if (!(await Location.hasServicesEnabledAsync().catch(() => true))) return setLocErr("الـ GPS (الموقع) مقفول في الموبايل — افتحه من فوق وارجع هنا");
      // آخر مكان معروف على طول، وبعدين مكان أدق لو جه (من غير ما تفضل الشاشة مستنية للأبد)
      try { const last = await Location.getLastKnownPositionAsync({ maxAge: 3 * 60 * 1000, requiredAccuracy: 300 }); if (last) setPos(last); } catch { /* */ }
      const within = <X,>(ms: number, p: Promise<X>) => Promise.race([p, new Promise<X>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
      let got = false;
      try { setPos(await within(15000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }))); got = true; } catch { /* */ }
      try { setPos(await within(20000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }))); got = true; } catch { /* */ }
      if (!got) setPos((p) => { if (!p) setLocErr("تعذّر تحديد موقعك — اطلع قريب من شباك أو افتح الواي فاي وجرّب تاني"); return p; });
    })();
  }, []);

  const selfie = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setErr("يجب أن تسمح بالكاميرا للسيلفي");
    const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.35, allowsEditing: false });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  };

  const shootReceipt = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setErr("يجب أن تسمح بالكاميرا لتصوير الإيصال");
    const r = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.back, quality: 0.5, allowsEditing: false });
    if (!r.canceled) { setReceipt(r.assets[0].uri); setErr(null); }
  };

  const send = async () => {
    setErr(null);
    if (!pos) return setErr(locErr ?? "ما زال يحدد موقعك…");
    if (h?.selfie && !photo) return setErr("صوّر سيلفي الأول");
    if (needAlways && !always) return setErr("اسمح للتطبيق بالموقع «طول الوقت» الأول");
    if (needReceipt && !receipt) return setErr("صوّر إيصال آخر أوردر سلّمته الأول");
    setBusy(true);
    try {
      let path: string | null = null;
      if (photo) {
        const { data: u } = await sb.auth.getUser();
        path = `${u.user?.id}/${new Date().toISOString().slice(0, 10)}-${Date.now()}.jpg`;
        const bytes = await (await fetch(photo)).arrayBuffer();
        const { error: ue } = await sb.storage.from("hr").upload(path, bytes, { contentType: "image/jpeg" });
        if (ue) throw ue;
      }
      let rpath: string | null = null;
      if (receipt) {
        const { data: u } = await sb.auth.getUser();
        rpath = `${u.user?.id}/receipt-${new Date().toISOString().slice(0, 10)}-${Date.now()}.jpg`;
        const rb = await (await fetch(receipt)).arrayBuffer();
        const { error: re } = await sb.storage.from("hr").upload(rpath, rb, { contentType: "image/jpeg" });
        if (re) throw re;
      }
      const { data, error } = await sb.rpc("staff_punch", {
        p_kind: kind, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_acc: pos.coords.accuracy ?? null,
        p_selfie: path, p_device: await deviceId(), p_model: `${Device.manufacturer ?? ""} ${Device.modelName ?? ""}`.trim(), p_report: report,
        ...(rpath ? { p_receipt: rpath } : {}),
      });
      if (error && /إيصال/.test(error.message ?? "")) { setNeedReceipt(true); throw error; }
      if (error) throw error;
      setDone(data as { status: string; flags: string[]; loc: string | null; distance: number | null });
      syncFence(true);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };

  const title = kind === "out" ? "تسجيل انصراف" : "تسجيل حضور";
  if (done) return (
    <View style={{ flex: 1 }}>
      <Head title={title} back={false} />
      <View style={{ padding: 22, gap: 14 }}>
        <Card style={{ alignItems: "center", paddingVertical: 28 }}>
          <T style={{ fontSize: 60, textAlign: "center" }}>{done.status === "ok" ? "✅" : "⏳"}</T>
          <T b style={{ fontSize: 20, textAlign: "center" }}>{done.status === "ok" ? (kind === "out" ? "تم تسجيل انصرافك" : "تم تسجيل حضورك") : "تم التسجيل — في انتظار موافقة المدير"}</T>
          {done.loc && <T style={{ color: C.mid, textAlign: "center" }}>{done.loc}{done.distance != null ? ` · ${done.distance} متر` : ""}</T>}
          {done.flags.map((f) => <Badge key={f} kind="wait" t={f} />)}
        </Card>
        <Btn title="تمام" onPress={() => router.replace("/")} />
      </View>
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <Head title={title} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 120 + ins.bottom }} keyboardShouldPersistTaps="handled">
        <Card>
          <T b>📍 الموقع</T>
          {pos ? <T style={{ color: C.green }}>تم تحديد موقعك (دقة {Math.round(pos.coords.accuracy ?? 0)} متر)</T> : <T style={{ color: locErr ? C.red : C.mid }}>{locErr ?? "جارٍ تحديد موقعك…"}</T>}
        </Card>
        {needAlways && always === false && (
          <Card style={{ borderColor: C.red, borderWidth: 1.5 }}>
            <T b>📍 لازم إذن الموقع «طول الوقت»</T>
            <T style={{ color: C.mid, fontSize: 13.5 }}>عشان انصرافك يتسجّل لوحده لما تسيب مكان الشغل. اختار «السماح طول الوقت» (Allow all the time) في الشاشة اللي هتفتح، وارجع هنا.</T>
            <Btn title="اسمح بالموقع طول الوقت" onPress={async () => setAlways(await askAlways())} />
          </Card>
        )}
        {h?.selfie !== false && (
          <Card>
            <T b>🤳 سيلفي</T>
            {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: 260, borderRadius: 14 }} /> : null}
            <Btn outline title={photo ? "صوّر مرة أخرى" : "صوّر سيلفي"} onPress={selfie} />
          </Card>
        )}
        {kind === "out" && needReceipt && (
          <Card style={{ borderColor: C.y, borderWidth: 2 }}>
            <T b>🧾 صورة إيصال آخر أوردر</T>
            <T style={{ color: C.mid, fontSize: 13.5 }}>انت بتسجّل انصراف من برّه الفرع. صوّر إيصال آخر أوردر سلّمته، والموارد البشرية هتراجعه.</T>
            {receipt ? <Image source={{ uri: receipt }} style={{ width: "100%", height: 260, borderRadius: 14 }} resizeMode="contain" /> : null}
            <Btn y={!receipt} outline={!!receipt} title={receipt ? "صوّر الإيصال تاني" : "صوّر الإيصال"} onPress={shootReceipt} />
          </Card>
        )}
        {kind === "out" && (
          <Card>
            <T b>📝 تقرير اليوم (اختياري)</T>
            <Input value={report} onChangeText={setReport} placeholder="ماذا عملت اليوم؟" multiline style={{ minHeight: 90, textAlignVertical: "top", paddingTop: 12 }} />
          </Card>
        )}
        <Err t={err} />
      </ScrollView>
      <View style={{ position: "absolute", left: 18, right: 18, bottom: 18 + ins.bottom }}>
        <Btn y title={title} onPress={send} busy={busy} disabled={!pos || (needAlways && !always)} />
      </View>
    </View>
  );
}
