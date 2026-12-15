import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errMsg, sb } from "@/lib/supabase";
import { Badge, Btn, Card, Err, Head, Ok, T } from "@/lib/ui";
import { C, hhmm } from "@/lib/theme";

type Tmp = { temp: number; at: string } | null;
type Trip = { id: number; no: number; truck: string; vehicle_id: number | null; status: string; left_at: string | null; loaded_ok_at: string | null;
  stops: { loc: string; name: string; crates: number; boxes: number; transfer: { id: number; status: string } | null; arrive: Tmp; leave: Tmp }[] };
const MAX = 4, MIN = -2;
const badT = (t?: number) => t != null && (t > MAX || t < MIN);
const ST: Record<string, ["ok" | "wait" | "bad" | "y", string]> = { loading: ["y", "قيد التحميل"], out: ["wait", "في الطريق"], done: ["ok", "منتهية"] };

export default function Trips() {
  const ins = useSafeAreaInsets();
  const [list, setList] = useState<Trip[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [tv, setTv] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { const { data, error } = await sb.rpc("driver_trips"); if (error) setErr(errMsg(error)); else setList((data ?? []) as Trip[]); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const act = async (p: PromiseLike<{ error: unknown }>) => { setErr(null); setOk(null); const { error } = await p; if (error) setErr(errMsg(error)); load(); };
  const temp = async (t: Trip, loc: string, kind: "arrive" | "leave") => {
    const k = `${t.id}:${loc}:${kind}`; const v = Number((tv[k] ?? "").replace(",", ".").replace("−", "-"));
    if (!(tv[k] ?? "").trim() || Number.isNaN(v)) return setErr("اكتب درجة حرارة التلاجة");
    setErr(null); setOk(null);
    const { data, error } = await sb.rpc("trip_temp_set", { p_trip: t.id, p_loc: loc, p_kind: kind, p_temp: v });
    if (error) return setErr(errMsg(error));
    const r = data as { bad: boolean; max: number; min: number };
    if (r.bad) setErr(`⚠️ الحرارة ${v}° خارج المسموح (${r.min}° إلى ${r.max}°) — تم التسجيل وبلّغ المسؤول`); else setOk(`تم تسجيل ${v}° ✓`);
    setTv({ ...tv, [k]: "" }); load();
  };
  const TempBox = ({ t, loc, kind, label }: { t: Trip; loc: string; kind: "arrive" | "leave"; label: string }) => {
    const k = `${t.id}:${loc}:${kind}`;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T style={{ flex: 1, fontSize: 13 }}>{label}</T>
        <TextInput value={tv[k] ?? ""} onChangeText={(x) => setTv({ ...tv, [k]: x })} keyboardType="numbers-and-punctuation" placeholder="°م"
          style={{ width: 70, height: 40, borderWidth: 1.5, borderColor: C.border, borderRadius: 10, textAlign: "center", backgroundColor: C.white, fontSize: 16 }} />
        <Btn y title="سجّل" onPress={() => temp(t, loc, kind)} style={{ height: 40, paddingHorizontal: 14 }} />
      </View>
    );
  };
  return (
    <View style={{ flex: 1 }}>
      <Head title="رحلاتي" />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 + ins.bottom }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Btn outline title="🚛 عربيتي: سولار، زيت، صيانة" onPress={() => router.push({ pathname: "/car", params: { v: String(list.find((t) => t.status !== "done")?.vehicle_id ?? "") } })} />
        <Ok t={ok} />
        <Err t={err} />
        {list.map((t) => (
          <Card key={t.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T b style={{ fontSize: 17 }}>رحلة #{t.no} · {t.truck}</T>
              <Badge kind={ST[t.status][0]} t={ST[t.status][1]} />
            </View>
            {t.left_at && <T style={{ color: C.mid }}>خرجت {hhmm(t.left_at)}</T>}
            {t.stops.map((s) => (
              <View key={s.loc} style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View><T b>{s.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{s.crates} صندوق · {s.boxes} علبة</T></View>
                  {s.transfer ? <Badge kind={s.transfer.status === "received" || s.transfer.status === "done" ? "ok" : "wait"} t={s.transfer.status === "transit" ? "في انتظار استلام الفرع" : "الفرع استلم"} /> : null}
                </View>
                {t.status === "out" && (
                  <>
                    {s.arrive ? <T style={{ fontSize: 13, color: badT(s.arrive.temp) ? C.red : C.green }}>🌡️ عند الوصول: {s.arrive.temp}° · {hhmm(s.arrive.at)}</T>
                      : <TempBox t={t} loc={s.loc} kind="arrive" label="🌡️ أول ما وصلت: حرارة التلاجة" />}
                    {s.arrive && (s.leave ? <T style={{ fontSize: 13, color: badT(s.leave.temp) ? C.red : C.green }}>🌡️ عند التحرك: {s.leave.temp}° · {hhmm(s.leave.at)}</T>
                      : <TempBox t={t} loc={s.loc} kind="leave" label="🌡️ أول ما تتحرك: حرارة التلاجة" />)}
                  </>
                )}
                {t.status === "done" && (s.arrive || s.leave) && <T style={{ fontSize: 12.5, color: C.mid }}>🌡️ وصول {s.arrive?.temp ?? "—"}° · تحرك {s.leave?.temp ?? "—"}°</T>}
              </View>
            ))}
            {t.status === "loading" && !t.loaded_ok_at && <Btn y title="عدّيت الصناديق والتحميل مظبوط" onPress={() => act(sb.rpc("driver_confirm_load", { p_trip: t.id }))} />}
            {t.status === "loading" && t.loaded_ok_at && <Btn title="🚚 خرجت من المصنع" onPress={() => act(sb.rpc("trip_depart", { p_trip: t.id }))} />}
            {t.status === "out" && <T style={{ color: C.mid, fontSize: 12.5 }}>كل فرع يستلم بمسح الصناديق عنده، وستتحدّث حالته هنا.</T>}
          </Card>
        ))}
        {!list.length && <T style={{ color: C.mid }}>لا توجد رحلات عليك الآن</T>}
      </ScrollView>
    </View>
  );
}
