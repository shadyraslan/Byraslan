import { useCallback, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import { LeaveBook } from "@/lib/leavebook";
import { Kpi } from "@/lib/charts";
import { Box, Screen } from "@/lib/screen";

type P = {
  id: string; name: string; phone: string | null; job: string | null; loc: string | null; manager: string | null; hire_date: string | null; rest_day: number | null; shift_start: string | null;
  pay: { type: string; base: number; allowances: number; per_order: number } | null;
  rules: { hours: string; flex: number | null; place: string; template: string | null } | null;
  today: { kind: string; at: string; loc: string | null; status: string }[];
  month: { present: number; absent: number; late: number; late_min: number; early: number; worked_hours: number; ot_hours: number; req_days: number; open_day: boolean };
  days: { d: string; i: string | null; o: string | null }[];
  annual_left: number; custody: number; penalties: { n: number; month: number }; leaves_pending: number;
  sales_month: { n: number; v: number }; projects: { id: number; name: string; role: string }[];
};
const DAYS = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const PLACE: Record<string, string> = { branch: "من فرعه بس", places: "من فروع محددة", any: "من فرع أو مكان متسجّل ليه", free: "من أي مكان", pilot: "طيار: من فرعه" };
const PT: Record<string, string> = { monthly: "شهري", daily: "يومي", hourly: "بالساعة" };

/** ملف الموظف: النهارده، الشهر ده، آخر أسبوعين، والبيانات الأساسية */
export default function Employee() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("staff_profile", { p_user: id });
    if (error) setErr(error.message); else { setErr(null); setP(data as P); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const last = p?.today[p.today.length - 1];
  const inNow = last?.kind === "in";
  const Row = ({ a, v }: { a: string; v?: string | null }) => (v ? <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}><T style={{ color: "#BBB" }}>{a}</T><T b>{v}</T></View> : null);
  return (
    <Screen title={p?.name ?? "الموظف"} sub={p ? [p.job, p.loc].filter(Boolean).join(" · ") : undefined} err={err} onRefresh={load}>
      {p && (
        <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 18, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: inNow ? C.y : C.mid }} />
            <T b style={{ color: C.white, fontSize: 18 }}>{inNow ? `حاضر من ${last?.at}${last?.loc ? ` في ${last.loc}` : ""}` : last ? `انصرف ${last.at}` : "ما حضرش النهارده"}</T>
          </View>
          {p.today.length > 1 && <T style={{ color: "#9a9a9a", fontSize: 12.5 }}>{p.today.map((x) => `${x.kind === "in" ? "حضور" : "انصراف"} ${x.at}`).join(" · ")}</T>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {!!p.phone && (
              <Pressable onPress={() => Linking.openURL(`tel:${p.phone}`)} style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.y, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Ionicons name="call" size={16} color={C.black} /><T b style={{ color: C.black }}>اتصل</T>
              </Pressable>
            )}
            {([["reward", "🎉 مكافأة"], ["penalty", "⚠️ جزاء / خصم"]] as const).map(([m, label]) => (
              <Pressable key={m} onPress={() => router.push({ pathname: "/discipline", params: { who: p.id, name: p.name, job: p.job ?? "", loc: p.loc ?? "", mode: m } })}
                style={{ borderWidth: 1.5, borderColor: C.y, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                <T b style={{ color: C.y }}>{label}</T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {p && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Kpi t="أيام حضور الشهر ده" v={`${p.month.present} من ${p.month.req_days}`} />
          <Kpi t="ساعات شغل" v={`${p.month.worked_hours}`} />
          <Kpi t="غياب" v={String(p.month.absent)} tone={p.month.absent ? "bad" : undefined} />
          <Kpi t="تأخير" v={p.month.late ? `${p.month.late} مرة (${p.month.late_min} د)` : "0"} tone={p.month.late ? "bad" : undefined} />
          <Kpi t="رصيد السنوي" v={`${p.annual_left} يوم`} />
          <Kpi t="جزاءات الشهر ده" v={String(p.penalties.month)} tone={p.penalties.month ? "bad" : undefined} />
          {Number(p.custody) !== 0 && <Kpi t="عهدة معاه" v={money(p.custody)} />}
          {p.sales_month.n > 0 && <Kpi t="مبيعاته كاشير الشهر ده" v={money(p.sales_month.v)} />}
        </View>
      )}
      {!!p && <Box><LeaveBook user={p.id} /></Box>}
      {!!p?.days.length && (
        <Box title="آخر أسبوعين">
          {p.days.map((x) => (
            <View key={x.d} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
              <T style={{ color: "#BBB" }}>{DAYS[new Date(x.d + "T12:00:00").getDay()]} {Number(x.d.slice(8))}/{Number(x.d.slice(5, 7))}</T>
              <T b>{x.i ?? "—"} ← {x.o ?? (x.d === p.days[0].d && inNow ? "لسه" : "ما سجّلش انصراف")}</T>
            </View>
          ))}
        </Box>
      )}
      {p && (
        <Box title="بياناته">
          <Row a="المدير المباشر" v={p.manager} />
          <Row a="تاريخ التعيين" v={p.hire_date} />
          <Row a="الوردية" v={p.rules?.template ?? (p.rules?.hours === "flex" ? `مرنة ${p.rules.flex ?? ""} ساعة` : p.shift_start ? `من ${p.shift_start}` : null)} />
          <Row a="الراحة" v={p.rest_day == null ? null : p.rest_day === -1 ? "مرنة (المدير بيحددها)" : DAYS[p.rest_day]} />
          <Row a="الحضور" v={p.rules ? (PLACE[p.rules.place] ?? p.rules.place) : null} />
          {p.pay && <Row a="المرتب" v={`${money(p.pay.base)} ${PT[p.pay.type] ?? ""}${Number(p.pay.allowances) ? ` + بدلات ${money(p.pay.allowances)}` : ""}`} />}
          <Row a="طلبات مستنية" v={p.leaves_pending ? String(p.leaves_pending) : null} />
        </Box>
      )}
      {!!p?.projects.length && (
        <Box title="مشاريعه">
          {p.projects.map((x) => <Pressable key={x.id} onPress={() => router.push({ pathname: "/project", params: { id: String(x.id) } })}><T>📁 {x.name}</T></Pressable>)}
        </Box>
      )}
    </Screen>
  );
}
