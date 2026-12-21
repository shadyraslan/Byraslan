import { useCallback, useState } from "react";
import { Alert, Image, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { errMsg, sb } from "@/lib/supabase";
import { Badge, Btn, Card, Chip, Err, Head, Input, Ok, T } from "@/lib/ui";
import { C, day, money } from "@/lib/theme";

type Pay = { id: number; no: number; day: string; amount: number; note: string; paid_via: string; photos: string[]; status: string; acc_note: string | null };
const VIA: [string, string][] = [["pocket", "من جيبي"], ["bank", "البنك"], ["safe", "خزنة الإدارة"], ["wallet", "إنستاباي / محفظة"], ["other", "حاجة تانية"]];
const VN = new Map(VIA);
const ST: Record<string, [string, "ok" | "wait" | "bad" | "y"]> = { new: ["مستنية المحاسب", "wait"], posted: ["اترحّلت ✓", "ok"], returned: ["المحاسب بيسأل", "bad"], cancelled: ["ملغية", "y"] };
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });

/** صرفياتي: المبلغ، اتصرف على إيه، دفعت منين، وصورة اختياري — والمحاسب يرحّلها */
export default function Payments() {
  const ins = useSafeAreaInsets();
  const [amt, setAmt] = useState(""); const [note, setNote] = useState(""); const [via, setVia] = useState("pocket"); const [d, setD] = useState(today);
  const [pics, setPics] = useState<{ uri: string; path?: string }[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  const [list, setList] = useState<Pay[]>([]); const [edit, setEdit] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data: u } = await sb.auth.getUser();
    const { data } = await sb.from("founder_payments").select("id,no,day,amount,note,paid_via,photos,status,acc_note").eq("by", u.user?.id ?? "").order("id", { ascending: false }).limit(100);
    setList((data ?? []) as Pay[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setErr("محتاج إذن الكاميرا أو الصور"); return; }
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, allowsMultipleSelection: true, mediaTypes: ["images"] });
    if (r.canceled) return;
    setPics((x) => [...x, ...r.assets.map((a) => ({ uri: a.uri }))]);
  };
  const upload = async (uri: string) => {
    const buf = await (await fetch(uri)).arrayBuffer();
    const path = `founder/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const { error } = await sb.storage.from("docs").upload(path, buf, { contentType: "image/jpeg" });
    if (error) throw error;
    return path;
  };
  const reset = () => { setAmt(""); setNote(""); setVia("pocket"); setD(today()); setPics([]); setEdit(null); };
  const save = async () => {
    setErr(null); setOk(null);
    const n = Number(amt.replace(/[^\d.]/g, ""));
    if (!n) { setErr("اكتب المبلغ"); return; }
    if (!note.trim()) { setErr("اكتب اتصرف على إيه"); return; }
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const p of pics) paths.push(p.path ?? (await upload(p.uri)));
      const { error } = await sb.rpc("founder_pay_save", { p_id: edit, p_day: d, p_amount: n, p_note: note.trim(), p_via: via, p_photos: paths });
      if (error) throw error;
      reset(); setOk(edit ? "اتعدّلت ✓" : "اتسجّلت ✓ — المحاسب هيرحّلها"); load();
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const startEdit = async (p: Pay) => {
    setEdit(p.id); setAmt(String(p.amount)); setNote(p.note); setVia(p.paid_via); setD(p.day);
    const urls = await Promise.all(p.photos.map(async (x) => ({ path: x, uri: (await sb.storage.from("docs").createSignedUrl(x, 3600)).data?.signedUrl ?? "" })));
    setPics(urls);
  };
  const cancel = (p: Pay) => Alert.alert("تلغي الصرفية؟", `${money(p.amount)} — ${p.note}`, [{ text: "لأ" }, { text: "إلغاء الصرفية", style: "destructive", onPress: async () => { const { error } = await sb.rpc("founder_pay_cancel", { p_id: p.id }); if (error) setErr(errMsg(error)); load(); } }]);

  return (
    <View style={{ flex: 1 }}>
      <Head title="صرفياتي" sub="اكتب اللي دفعته والمحاسب يرحّله" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Card style={{ gap: 10 }}>
          <T b style={{ fontSize: 16 }}>{edit ? "✏️ تعديل صرفية" : "➕ صرفية جديدة"}</T>
          <Input value={amt} onChangeText={setAmt} placeholder="المبلغ" keyboardType="decimal-pad" style={{ fontSize: 22, fontWeight: "700", textAlign: "center" }} />
          <Input value={note} onChangeText={setNote} placeholder="اتصرف على إيه؟ (مثلاً: صيانة تلاجة المعادي)" />
          <T style={{ color: C.mid, fontSize: 13 }}>دفعت منين؟</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{VIA.map(([k, v]) => <Chip key={k} label={v} on={via === k} onPress={() => setVia(k)} />)}</View>
          <Input value={d} onChangeText={setD} placeholder="التاريخ 2026-12-21" keyboardType="numbers-and-punctuation" style={{ textAlign: "left" }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Btn outline title="📷 صوّر الدفع" onPress={() => pick(true)} style={{ flex: 1 }} />
            <Btn outline title="🖼️ من الصور" onPress={() => pick(false)} style={{ flex: 1 }} />
          </View>
          {pics.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {pics.map((p, i) => (
                <View key={p.uri + i}>
                  <Image source={{ uri: p.uri }} style={{ width: 70, height: 70, borderRadius: 10, backgroundColor: C.border }} />
                  <Pressable onPress={() => setPics((x) => x.filter((_, j) => j !== i))} style={{ position: "absolute", top: -6, left: -6, backgroundColor: C.black, borderRadius: 12 }}><Ionicons name="close" size={18} color={C.white} /></Pressable>
                </View>
              ))}
            </View>
          )}
          <T style={{ color: C.mid, fontSize: 12 }}>الصورة اختياري</T>
          <Btn y title={edit ? "احفظ التعديل" : "سجّل"} onPress={save} busy={busy} />
          {edit && <Btn outline title="رجوع من غير تعديل" onPress={reset} />}
          <Err t={err} /><Ok t={ok} />
        </Card>

        {list.map((p) => (
          <Card key={p.id} style={{ gap: 4, opacity: p.status === "cancelled" ? 0.5 : 1 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T b style={{ fontSize: 17 }}>{money(p.amount)}</T>
              <Badge t={ST[p.status]?.[0] ?? p.status} kind={ST[p.status]?.[1] ?? "y"} />
            </View>
            <T>{p.note}</T>
            <T style={{ color: C.mid, fontSize: 12 }}>{day(p.day)} · {VN.get(p.paid_via)}{p.photos.length ? ` · ${p.photos.length} صورة` : ""}</T>
            {p.status === "returned" && !!p.acc_note && <T b style={{ color: C.red, fontSize: 13 }}>المحاسب بيسأل: {p.acc_note}</T>}
            {(p.status === "new" || p.status === "returned") && (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                <Btn outline title="تعديل" onPress={() => startEdit(p)} style={{ flex: 1 }} />
                <Btn outline danger title="إلغاء" onPress={() => cancel(p)} style={{ flex: 1 }} />
              </View>
            )}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}
