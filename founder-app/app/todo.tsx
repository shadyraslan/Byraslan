import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sb, errMsg } from "@/lib/supabase";
import { Btn, Chip, Err, Head, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { MonthGrid } from "@/lib/monthgrid";
import { addDays, dayLabel, fromYmd, parseWhen, time12, ymd } from "@/lib/when";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // ٦ص ← ١١م
const pad = (n: number) => String(n).padStart(2, "0");

/** إضافة أو تعديل مهمة (من الزرار أو من رسالة فيها ميعاد) */
export default function Todo() {
  const ins = useSafeAreaInsets();
  const p = useLocalSearchParams<{ id?: string; d?: string; msg?: string; text?: string }>();
  const fromMsg = p.text ? parseWhen(p.text) : {};
  const [title, setTitle] = useState(p.text ? p.text.replace(/\s+/g, " ").trim().slice(0, 90) : "");
  const [note, setNote] = useState("");
  const [day, setDay] = useState<string | null>(fromMsg.day ?? p.d ?? null);
  const [time, setTime] = useState<string | null>(fromMsg.time ?? null);
  const [pick, setPick] = useState(false);
  const [month, setMonth] = useState(() => { const d = day ? fromYmd(day) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [quote, setQuote] = useState<string | null>(p.text ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!p.id) return;
    sb.from("todos").select("title, note, due_day, due_time, from_text, done_at").eq("id", Number(p.id)).single().then(({ data, error }) => {
      if (error) return setErr(errMsg(error));
      setTitle(data.title); setNote(data.note ?? ""); setDay(data.due_day); setTime(data.due_time ? data.due_time.slice(0, 5) : null); setQuote(data.from_text); setDone(!!data.done_at);
      if (data.due_day) { const d = fromYmd(data.due_day); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }
    });
  }, [p.id]);

  const today = ymd(new Date());
  const quick: [string, string][] = [[today, "النهارده"], [ymd(addDays(new Date(), 1)), "بكرة"], [ymd(addDays(new Date(), 2)), "بعد بكرة"]];
  const hour = time ? Number(time.slice(0, 2)) : null;
  const min = time ? Number(time.slice(3, 5)) : 0;

  const save = async () => {
    setBusy(true); setErr(null);
    const { error } = await sb.rpc("todo_save", { p_id: p.id ? Number(p.id) : null, p_title: title, p_note: note, p_day: day, p_time: day ? time : null, p_msg: p.msg && !p.id ? Number(p.msg) : null });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.back();
  };
  const remove = () => Alert.alert("تمسح المهمة؟", title, [{ text: "لا", style: "cancel" }, { text: "امسح", style: "destructive", onPress: async () => { const { error } = await sb.rpc("todo_remove", { p_id: Number(p.id) }); if (error) return setErr(errMsg(error)); router.back(); } }]);
  const toggleDone = async () => { const { error } = await sb.rpc("todo_done", { p_id: Number(p.id), p_done: !done }); if (error) return setErr(errMsg(error)); router.back(); };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Head title={p.id ? "تعديل المهمة" : "مهمة جديدة"} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }} keyboardShouldPersistTaps="handled">
        <Err t={err} />
        {!!quote && (
          <View style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, borderRightWidth: 3, borderRightColor: C.y, gap: 4 }}>
            <T style={{ color: C.mid, fontSize: 12 }}>من رسالة</T>
            <T style={{ fontSize: 14 }} numberOfLines={4}>{quote}</T>
            {!p.id && fromMsg.label && <T b style={{ fontSize: 12.5, color: C.ink }}>📅 لقيت فيها ميعاد: {fromMsg.label}</T>}
          </View>
        )}
        <View style={{ gap: 8 }}>
          <T b>المهمة</T>
          <Input value={title} onChangeText={setTitle} placeholder="مثلاً: أكلّم مورد الفراخ" multiline />
          <Input value={note} onChangeText={setNote} placeholder="ملاحظة (اختياري)" multiline style={{ minHeight: 60 }} />
        </View>

        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 12 }}>
          <T b>إمتى؟</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Chip label="من غير ميعاد" on={!day} onPress={() => { setDay(null); setTime(null); setPick(false); }} />
            {quick.map(([k, t]) => <Chip key={k} label={t} on={day === k} onPress={() => { setDay(k); setPick(false); }} />)}
            <Chip label={day && !quick.some(([k]) => k === day) ? `📅 ${dayLabel(day)}` : "📅 يوم تاني"} on={pick || (!!day && !quick.some(([k]) => k === day))} onPress={() => setPick((x) => !x)} />
          </View>
          {pick && <MonthGrid month={month} setMonth={setMonth} sel={day} onSel={(k) => { setDay(k); setPick(false); }} />}

          {!!day && (
            <View style={{ gap: 10 }}>
              <T b style={{ fontSize: 14 }}>الساعة {time ? `· ${time12(time)}` : "(اختياري)"}</T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                <Chip label="طول اليوم" on={!time} onPress={() => setTime(null)} />
                {HOURS.map((h) => <Chip key={h} label={`${h % 12 || 12} ${h < 12 ? "ص" : "م"}`} on={hour === h} onPress={() => setTime(`${pad(h)}:${pad(min)}`)} />)}
              </ScrollView>
              {hour != null && (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {[0, 15, 30, 45].map((m) => <Chip key={m} label={`:${pad(m)}`} on={min === m} onPress={() => setTime(`${pad(hour)}:${pad(m)}`)} />)}
                </View>
              )}
              <T style={{ color: C.mid, fontSize: 12.5 }}>{time ? "هتفكّرك قبلها بساعة وفي ميعادها، وتظهر في قايمة الصبح" : "هتظهر في قايمة مهام الصبح اليوم ده"}</T>
            </View>
          )}
        </View>

        <Btn title={p.id ? "احفظ التعديل" : "ضيف المهمة"} onPress={save} busy={busy} disabled={title.trim().length < 2} />
        {!!p.id && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn outline title={done ? "رجّعها مفتوحة" : "✓ خلصت"} onPress={toggleDone} style={{ flex: 1 }} />
            <Btn outline danger title="امسح" onPress={remove} style={{ flex: 1 }} />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
