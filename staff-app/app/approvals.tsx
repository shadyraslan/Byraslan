import { useCallback, useEffect, useState } from "react";
import { Image, Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sb } from "@/lib/supabase";
import { Badge, Btn, Card, Err, Head, Input, Ok, T } from "@/lib/ui";
import { C, day, hhmm } from "@/lib/theme";

type A = { k: string; ref: string; at: string; who: string | null; title: string; sub?: string; amount?: number | null; note?: string | null; link?: string | null; opt?: string; need_note?: boolean; need_note_reject?: boolean; photo_hr?: string | null };

const KIND: Record<string, string> = { leave: "إجازات وسلف", leave_mgr: "إجازات وسلف", shift_change: "تغيير وردية", penalty: "جزاء مقترح", permit: "أذون", attendance: "حضور", expense: "مصروفات", custody: "عهدة", override: "تجاوزات", deliverable: "مشاريع", price: "أسعار", replenish: "طلبات الفروع", free_place: "حضور من أي مكان", item_change: "تعديل صنف", overtime: "وقت إضافي", pilot_out: "انصراف طيار" };
const money = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** موافقاتي: كل حاجة مستنية موافقتك — توافق أو ترفض بضغطة */
export default function Approvals() {
  const ins = useSafeAreaInsets();
  const [list, setList] = useState<A[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("my_approvals");
    if (error) setErr(error.message); else setList(((data ?? []) as A[]).filter((a) => a.k !== "free_place"));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const decide = async (a: A, yes: boolean, opt?: boolean) => {
    setErr(null); setOk(null);
    if ((a.need_note || (!yes && a.need_note_reject)) && note.trim().length < 3) return setErr(yes ? "اكتب ملاحظتك أولاً" : "اكتب سبب الرفض أو المطلوب تعديله");
    setBusy(true);
    const { error } = await sb.rpc("approval_decide", { p_kind: a.k, p_ref: a.ref, p_ok: yes, p_note: note.trim() || null, p_opt: opt ?? null });
    setBusy(false);
    if (error) return setErr(error.message.replace(/^.*?ERROR:\s*/, ""));
    setOk(yes ? `تمت الموافقة ✅ — ${a.title}${a.who ? ` (${a.who})` : ""}` : `تم الرفض — ${a.title}`);
    setOpen(null); setNote(""); load();
  };

  const key = (a: A) => `${a.k}:${a.ref}`;
  return (
    <View style={{ flex: 1 }}>
      <Head title="موافقاتي" sub={list ? (list.length ? `${list.length} في انتظار قرارك` : "لا يوجد شيء في انتظارك") : undefined} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Ok t={ok} />
        {!open && <Err t={err} />}
        {list?.map((a) => {
          const on = open === key(a);
          return (
            <Pressable key={key(a)} onPress={() => { setOpen(on ? null : key(a)); setNote(""); setErr(null); }}>
              <Card style={on ? { borderColor: C.y, borderWidth: 2 } : undefined}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <T b style={{ flex: 1 }}>{a.title}</T>
                  {a.amount != null && <T b style={{ fontSize: 17 }}>{money(a.amount)} ج</T>}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  <Badge kind="y" t={KIND[a.k] ?? a.k} />
                  {!!a.who && <T style={{ color: C.mid }}>{a.who}</T>}
                  <T style={{ color: C.mid, fontSize: 12 }}>· {day(a.at)} {hhmm(a.at)}</T>
                </View>
                {!!a.sub && <T style={{ color: C.mid }}>{a.sub}</T>}
                {!!a.note && <T style={{ lineHeight: 24 }}>{a.note}</T>}
                {!!a.link && <T style={{ color: "#2563eb" }} onPress={() => Linking.openURL(a.link!)}>🔗 افتح المرفق</T>}
                {!!a.photo_hr && <HrPhoto path={a.photo_hr} />}
                {on && (
                  <View style={{ gap: 10, marginTop: 6 }}>
                    <Input value={note} onChangeText={setNote} placeholder={a.k === "pilot_out" ? "لو هترفض: اكتب الساعة الصح للانصراف (زي 7:40)" : a.need_note ? "ملاحظتك (إجباري)" : a.need_note_reject ? "ملاحظتك (إجبارية عند الرفض)" : "ملاحظة (اختياري)"} />
                    <Err t={err} />
                    {a.opt === "paid" ? (
                      <>
                        <Btn y title="✓ موافقة — الوقت رصيد ساعات" busy={busy} onPress={() => decide(a, true, false)} />
                        <Btn outline title="موافقة — مسامح" busy={busy} onPress={() => decide(a, true, true)} />
                      </>
                    ) : <Btn y title="✓ موافقة" busy={busy} onPress={() => decide(a, true)} />}
                    <Btn danger title="✕ رفض" busy={busy} onPress={() => decide(a, false)} />
                  </View>
                )}
              </Card>
            </Pressable>
          );
        })}
        {list && !list.length && <Card style={{ alignItems: "center", paddingVertical: 30 }}><T style={{ fontSize: 34 }}>👌</T><T b>لا يوجد شيء في انتظار موافقتك</T></Card>}
      </ScrollView>
    </View>
  );
}

/** صورة من مخزن الموارد البشرية (زي إيصال آخر أوردر للطيار) */
function HrPhoto({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { sb.storage.from("hr").createSignedUrl(path, 3600).then(({ data }) => setUri(data?.signedUrl ?? null)); }, [path]);
  if (!uri) return <T style={{ color: C.mid, fontSize: 12 }}>جارٍ تحميل الصورة…</T>;
  return <Pressable onPress={() => Linking.openURL(uri)}><Image source={{ uri }} style={{ width: "100%", height: 240, borderRadius: 12, backgroundColor: "#eee" }} resizeMode="contain" /></Pressable>;
}
