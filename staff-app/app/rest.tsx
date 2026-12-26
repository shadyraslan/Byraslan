import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errMsg, sb } from "@/lib/supabase";
import { Card, Err, Head, Ok, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type Day = { d: string; dow: number; off: boolean; auto: boolean; flex: boolean; shift: boolean; worked: boolean };
type W = { flex: boolean; today: string; weeks: { from: string; days: Day[] }[] };
const DN = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const dm = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;

/** يوم راحتي: الموظف اللي راحته مرنة بيختار يوم في الأسبوع (من السبت للجمعة). لو ما اختارش، أول يوم ما يحضرش فيه بيبقى راحته. */
export default function Rest() {
  const ins = useSafeAreaInsets();
  const [w, setW] = useState<W | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("my_rest_week");
    if (error) setErr(errMsg(error)); else { setErr(null); setW(data as W); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const pick = async (d: Day) => {
    setErr(null); setOk(null); setBusy(d.d);
    const { data, error } = await sb.rpc("my_rest_pick", { p_day: d.d });
    setBusy(null);
    if (error) return setErr(errMsg(error));
    setW(data as W); setOk(`يوم راحتك بقى ${DN[d.dow]} ${dm(d.d)}`);
  };
  return (
    <View style={{ flex: 1 }}>
      <Head title="يوم راحتي" sub="الأسبوع من السبت للجمعة" />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 + ins.bottom }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} /><Ok t={ok} />
        {w && !w.flex && <Card><T>يوم راحتك ثابت ومش محتاج تختاره.</T></Card>}
        {w?.flex && (
          <Card>
            <T b>ليك يوم راحة واحد كل أسبوع</T>
            <T style={{ color: C.mid }}>اختار اليوم اللي عايزه. لو ما اخترتش، أول يوم ماتحضرش فيه في الأسبوع هيتحسب راحتك، وأي غياب بعده هيتحسب غياب.</T>
          </Card>
        )}
        {w?.flex && w.weeks.map((wk, i) => {
          const rest = wk.days.find((x) => x.off);
          return (
            <Card key={wk.from}>
              <T b>{i === 0 ? "الأسبوع ده" : "الأسبوع الجاي"}  <T style={{ color: C.mid }}>{dm(wk.days[0].d)} – {dm(wk.days[6].d)}</T></T>
              <T style={{ color: rest ? C.ink : C.mid }}>{rest ? `راحتك: ${DN[rest.dow]} ${dm(rest.d)}${rest.auto ? " (اتحسبت أوتوماتيك)" : !rest.flex ? " (من مديرك)" : ""}` : "لسه ما اخترتش"}</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                {wk.days.map((x) => {
                  const past = x.d < w.today; const locked = past || x.worked || x.shift || (!!rest && !rest.flex) || (!!rest && rest.d < w.today);
                  return (
                    <Pressable key={x.d} disabled={locked || x.off || busy !== null} onPress={() => pick(x)}
                      style={{ width: "30%", flexGrow: 1, paddingVertical: 10, borderRadius: 14, alignItems: "center", borderWidth: 1.5,
                        borderColor: x.off ? C.y : C.border, backgroundColor: x.off ? C.y : "transparent", opacity: locked && !x.off ? 0.4 : 1 }}>
                      <T b style={{ color: x.off ? C.black : C.ink }}>{DN[x.dow]}</T>
                      <T style={{ fontSize: 12, color: x.off ? C.black : C.mid }}>{busy === x.d ? "…" : x.off ? "راحة" : x.worked ? "حضرت" : dm(x.d)}</T>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}
