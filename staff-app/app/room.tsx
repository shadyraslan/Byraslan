import { useCallback, useEffect, useRef, useState } from "react";
import { ActionSheetIOS, Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { errMsg, sb } from "@/lib/supabase";
import { Err, Head, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { parseWhen } from "@/lib/when";

type M = { id: number; by: string; name: string | null; body: string | null; deleted: boolean; files: string[]; at: string; reply: { id: number; name: string | null; body: string | null } | null };
type D = { messages: M[]; seen: number; write: boolean; me: string };
const hm = (s: string) => new Date(s).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
const dayOf = (s: string) => new Date(s).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });

/** المحادثة: رسايل وصور ورد على رسالة، بتتحدّث كل ٤ ثواني، والصح الأزرق لما الطرف التاني يقرا */
export default function Room() {
  const ins = useSafeAreaInsets();
  const { id: sid, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const id = Number(sid);
  const [d, setD] = useState<D | null>(null);
  const [title, setTitle] = useState(t ?? "");
  const [text, setText] = useState("");
  const [reply, setReply] = useState<M | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const scroll = useRef<ScrollView>(null);
  const lastId = useRef(0);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("chat_messages_list", { p_room: id, p_before: null, p_limit: 80 });
    if (error) return setErr(errMsg(error));
    const x = data as D; setD(x);
    const mx = x.messages.length ? x.messages[x.messages.length - 1].id : 0;
    if (mx !== lastId.current) { lastId.current = mx; setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); const iv = setInterval(load, 4000); return () => clearInterval(iv); }, [load]));
  useEffect(() => {
    if (title) return;
    sb.rpc("chat_my_rooms").then(({ data }) => { const r = ((data ?? []) as { id: number; title: string }[]).find((x) => x.id === id); if (r) setTitle(r.title); });
  }, [id, title]);
  // روابط الصور
  useEffect(() => {
    const need = (d?.messages ?? []).flatMap((m) => m.files).filter((f) => !urls[f]);
    if (!need.length) return;
    sb.storage.from("chat").createSignedUrls(need, 3600).then(({ data }) => {
      const add: Record<string, string> = {}; (data ?? []).forEach((x) => { if (x.path && x.signedUrl) add[x.path] = x.signedUrl; });
      setUrls((u) => ({ ...u, ...add }));
    });
  }, [d, urls]);

  const send = async (files: string[] = []) => {
    if (!text.trim() && !files.length) return;
    setBusy(true); setErr(null);
    const { error } = await sb.rpc("chat_send", { p_room: id, p_body: text, p_files: files, p_reply: reply?.id ?? null });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setText(""); setReply(null); load();
  };
  const photo = async (cam: boolean) => {
    const p = cam ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return setErr("اسمح للتطبيق بالكاميرا أو الصور");
    const r = cam ? await ImagePicker.launchCameraAsync({ quality: 0.5 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.5, mediaTypes: ["images"] });
    if (r.canceled) return;
    setBusy(true);
    const path = `${id}/${Date.now()}.jpg`;
    const { error } = await sb.storage.from("chat").upload(path, await (await fetch(r.assets[0].uri)).arrayBuffer(), { contentType: "image/jpeg" });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    send([path]);
  };
  const attach = () => {
    if (Platform.OS === "ios") ActionSheetIOS.showActionSheetWithOptions({ options: ["الكاميرا", "الصور", "إلغاء"], cancelButtonIndex: 2 }, (i) => { if (i < 2) photo(i === 0); });
    else Alert.alert("إرسال صورة", "", [{ text: "الكاميرا", onPress: () => photo(true) }, { text: "الصور", onPress: () => photo(false) }, { text: "إلغاء", style: "cancel" }]);
  };
  const toTodo = (m: M) => router.push({ pathname: "/todo", params: { msg: String(m.id), text: m.body ?? "" } });
  const longPress = (m: M) => {
    const mine = m.by === d?.me;
    Alert.alert("الرسالة", m.body ?? "", [
      { text: "↩️ رد", onPress: () => setReply(m) },
      ...(!m.deleted && m.body ? [{ text: "📌 اعملها مهمة", onPress: () => toTodo(m) }] : []),
      ...(mine && !m.deleted ? [{ text: "🗑 حذف", style: "destructive" as const, onPress: async () => { const { error } = await sb.rpc("chat_delete", { p_id: m.id }); if (error) setErr(errMsg(error)); load(); } }] : []),
      { text: "إلغاء", style: "cancel" as const },
    ]);
  };

  let lastDay = "";
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#EFEAE2" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Head title={title || "محادثة"} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 12, gap: 6 }}>
        {d?.messages.map((m) => {
          const mine = m.by === d.me; const day = dayOf(m.at); const showDay = day !== lastDay; lastDay = day;
          return (
            <View key={m.id}>
              {showDay && <View style={{ alignSelf: "center", backgroundColor: "rgba(255,255,255,.85)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 6 }}><T style={{ fontSize: 12, color: C.mid }}>{day}</T></View>}
              <Pressable onLongPress={() => longPress(m)} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", backgroundColor: mine ? "#D9FDD3" : C.white, borderRadius: 14, padding: 8, paddingHorizontal: 10, gap: 3 }}>
                {!mine && <T b style={{ fontSize: 12.5, color: "#0E7490" }}>{m.name}</T>}
                {m.reply && <View style={{ borderStartWidth: 3, borderStartColor: C.y, backgroundColor: "rgba(0,0,0,.05)", borderRadius: 8, padding: 6 }}><T b style={{ fontSize: 11.5 }}>{m.reply.name}</T><T numberOfLines={2} style={{ fontSize: 12, color: C.mid }}>{m.reply.body ?? "📎 صورة"}</T></View>}
                {m.files.map((f) => !urls[f] ? <T key={f} style={{ color: C.mid }}>📎 …</T>
                  : /\.(jpe?g|png|webp|gif)$/i.test(f) ? <Pressable key={f} onPress={() => Linking.openURL(urls[f])}><Image source={{ uri: urls[f] }} style={{ width: 220, height: 220, borderRadius: 10 }} resizeMode="cover" /></Pressable>
                  : <T key={f} style={{ color: "#2563EB" }} onPress={() => Linking.openURL(urls[f])}>📎 {f.split("/").pop()?.replace(/^\d+-/, "")}</T>)}
                {m.deleted ? <T style={{ color: C.mid, fontStyle: "italic" }}>🚫 رسالة محذوفة</T> : !!m.body && <T style={{ fontSize: 15.5, lineHeight: 23 }}>{m.body}</T>}
                {!m.deleted && !!m.body && (() => { const w = parseWhen(m.body); return w.label ? <Pressable onPress={() => toTodo(m)} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: C.ySoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, marginTop: 2 }}><Ionicons name="calendar-outline" size={14} color={C.ink} /><T b style={{ fontSize: 12, color: C.ink }}>{w.label} · اعملها مهمة</T></Pressable> : null; })()}
                <View style={{ flexDirection: "row", gap: 4, alignSelf: "flex-start", alignItems: "center" }}>
                  <T style={{ fontSize: 10.5, color: C.mid }}>{hm(m.at)}</T>
                  {mine && <Ionicons name="checkmark-done" size={15} color={d.seen >= m.id ? "#34B7F1" : C.mid} />}
                </View>
              </Pressable>
            </View>
          );
        })}
        {d && !d.messages.length && <T style={{ textAlign: "center", color: C.mid, marginTop: 30 }}>ابدأ المحادثة 👋</T>}
        <Err t={err} />
      </ScrollView>
      {d?.write === false ? (
        <View style={{ padding: 12, paddingBottom: 12 + ins.bottom, backgroundColor: C.white }}><T style={{ textAlign: "center", color: C.mid }}>الكتابة هنا للمديرين فقط</T></View>
      ) : (
        <View style={{ backgroundColor: C.off, paddingBottom: 8 + ins.bottom, paddingTop: 6, paddingHorizontal: 8, gap: 6 }}>
          {reply && (
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: C.white, borderRadius: 10, padding: 8, gap: 8, borderStartWidth: 3, borderStartColor: C.y }}>
              <View style={{ flex: 1 }}><T b style={{ fontSize: 12 }}>رد على {reply.name}</T><T numberOfLines={1} style={{ fontSize: 12, color: C.mid }}>{reply.body ?? "📎 صورة"}</T></View>
              <Pressable onPress={() => setReply(null)}><Ionicons name="close" size={20} color={C.mid} /></Pressable>
            </View>
          )}
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <Pressable onPress={attach} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name="camera-outline" size={26} color={C.mid} /></Pressable>
            <TextInput value={text} onChangeText={setText} placeholder="اكتب رسالة" multiline
              style={{ flex: 1, minHeight: 44, maxHeight: 120, backgroundColor: C.white, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15.5, textAlign: "right" }} />
            <Pressable disabled={busy || !text.trim()} onPress={() => send()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? C.y : C.border, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="send" size={20} color={C.black} style={{ transform: [{ scaleX: -1 }] }} />
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
