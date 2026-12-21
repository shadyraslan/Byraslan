import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { Card, Err, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";

type Board = {
  month: string; at: string;
  money: { code: string; name: string; bal: number }[];
  receivable: { customers: number; custody: number; online: number; suppliers: number; stock: number };
  pnl: { sales: number; cogs: number; opex: number };
  branches: { loc: string | null; name: string; sales: number; cogs: number; opex: number }[];
  expenses: { name: string; v: number }[];
  payroll: { status: string; people: number; gross: number; deductions: number; net: number; by_loc: { name: string; n: number; net: number }[] } | null;
  waiting: { approvals: number; payments_new: number; payments_returned: number };
};
const MN = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const PST: Record<string, string> = { draft: "مسودة", sent: "مستني الاعتماد", approved: "معتمد", paid: "اتصرف" };
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

/** الرئيسية: الفلوس دلوقتي، أرباح الشهر، المرتبات، واللي مستنيك */
export default function Home() {
  const ins = useSafeAreaInsets();
  const [off, setOff] = useState(0);
  const [b, setB] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const month = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; })();
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("founder_board", { p_month: month });
    if (error) setErr(error.message); else { setErr(null); setB(data as Board); }
  }, [month]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const cash = (b?.money ?? []).reduce((a, x) => a + Number(x.bal), 0);
  const gp = b ? Number(b.pnl.sales) - Number(b.pnl.cogs) : 0;
  const np = b ? gp - Number(b.pnl.opex) : 0;
  const mLabel = `${MN[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

  const Tile = ({ ic, t, s, to, n }: { ic: keyof typeof Ionicons.glyphMap; t: string; s: string; to: string; n?: number }) => (
    <Pressable onPress={() => router.push(to as never)} style={{ flex: 1, minWidth: "45%", backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14, gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.ySoft, alignItems: "center", justifyContent: "center" }}><Ionicons name={ic} size={20} color={C.black} /></View>
        {!!n && <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.red, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}><T b style={{ color: C.white, fontSize: 12 }}>{n}</T></View>}
      </View>
      <T b style={{ fontSize: 15 }}>{t}</T>
      <T style={{ color: C.mid, fontSize: 12 }}>{s}</T>
    </Pressable>
  );
  const Row = ({ a, v, red, bold }: { a: string; v: string; red?: boolean; bold?: boolean }) => (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
      <T style={{ color: bold ? C.black : "#444" }} b={bold}>{a}</T><T b style={{ color: red ? C.red : C.black }}>{v}</T>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: C.black, paddingTop: ins.top + 12, paddingBottom: 18, paddingHorizontal: 18, gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T b style={{ color: C.white, fontSize: 20 }}>باي رسلان — المؤسس</T>
          <Pressable onPress={() => sb.auth.signOut()}><Ionicons name="log-out-outline" size={22} color="#999" /></Pressable>
        </View>
        <T style={{ color: "#aaa", fontSize: 13 }}>الفلوس في الخزن والبنوك دلوقتي</T>
        <T b style={{ color: C.y, fontSize: 32 }}>{b ? money(cash) : "…"}</T>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Tile ic="pulse" t="لايف" s="المبيعات والطلبات دلوقتي" to="/live" />
          <Tile ic="receipt-outline" t="صرفياتي" s="سجّل اللي دفعته" to="/payments" n={b?.waiting.payments_returned} />
          <Tile ic="checkmark-done" t="الموافقات" s="مستنية قرارك" to="/approvals" n={b?.waiting.approvals} />
          <Tile ic="bar-chart-outline" t="تقارير" s="اليوم وآخر ٧ أيام" to="/reports" />
        </View>

        {b && (
          <Card>
            <T b style={{ fontSize: 16, marginBottom: 6 }}>🏦 الخزن والبنوك</T>
            {b.money.map((x) => <Row key={x.code} a={x.name} v={money(x.bal)} red={Number(x.bal) < 0} />)}
            <View style={{ height: 1, backgroundColor: C.border, marginVertical: 6 }} />
            <Row a="لينا عند العملاء (آجل)" v={money(b.receivable.customers)} />
            <Row a="طلبات أونلاين تحت التحصيل" v={money(b.receivable.online)} />
            <Row a="عُهد مع الموظفين" v={money(b.receivable.custody)} />
            <Row a="علينا للموردين" v={money(b.receivable.suppliers)} red />
            <Row a="المخزون (بالتكلفة)" v={money(b.receivable.stock)} />
          </Card>
        )}

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={() => setOff((x) => x + 1)} style={{ padding: 8 }}><Ionicons name="chevron-forward" size={22} /></Pressable>
          <T b style={{ fontSize: 16 }}>{mLabel}</T>
          <Pressable disabled={off === 0} onPress={() => setOff((x) => Math.max(0, x - 1))} style={{ padding: 8, opacity: off === 0 ? 0.3 : 1 }}><Ionicons name="chevron-back" size={22} /></Pressable>
        </View>

        {b && (
          <Card>
            <T b style={{ fontSize: 16, marginBottom: 6 }}>📈 أرباح وخسائر الشهر</T>
            <Row a="المبيعات" v={money(b.pnl.sales)} />
            <Row a="تكلفة البضاعة والهالك" v={money(b.pnl.cogs)} />
            <Row a={`مجمل الربح (${pct(gp, Number(b.pnl.sales))})`} v={money(gp)} bold />
            <Row a="المصروفات" v={money(b.pnl.opex)} />
            <Row a={`صافي الربح (${pct(np, Number(b.pnl.sales))})`} v={money(np)} red={np < 0} bold />
            {b.branches.length > 0 && <View style={{ height: 1, backgroundColor: C.border, marginVertical: 8 }} />}
            {b.branches.map((x) => {
              const n = Number(x.sales) - Number(x.cogs) - Number(x.opex);
              return (
                <View key={x.loc ?? "x"} style={{ paddingVertical: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T b>{x.name}</T><T b style={{ color: n < 0 ? C.red : C.green }}>{money(n)}</T></View>
                  <T style={{ color: C.mid, fontSize: 12 }}>مبيعات {money(x.sales)} · تكلفة {money(x.cogs)} · مصروفات {money(x.opex)}</T>
                </View>
              );
            })}
            {b.expenses.length > 0 && <View style={{ height: 1, backgroundColor: C.border, marginVertical: 8 }} />}
            {b.expenses.length > 0 && <T b style={{ marginBottom: 2 }}>المصروفات بالتفصيل</T>}
            {b.expenses.map((x) => <Row key={x.name} a={x.name} v={money(x.v)} />)}
          </Card>
        )}

        {b && (
          <Card>
            <T b style={{ fontSize: 16, marginBottom: 6 }}>👥 مرتبات {mLabel}</T>
            {!b.payroll || !b.payroll.people ? <T style={{ color: C.mid }}>المرتبات لسه ما اتحسبتش للشهر ده</T> : (
              <>
                <Row a="الحالة" v={PST[b.payroll.status] ?? b.payroll.status} />
                <Row a="عدد الموظفين" v={String(b.payroll.people)} />
                <Row a="الإجمالي قبل الخصومات" v={money(b.payroll.gross)} />
                <Row a="الخصومات" v={money(b.payroll.deductions)} />
                <Row a="الصافي المطلوب صرفه" v={money(b.payroll.net)} bold />
                <View style={{ height: 1, backgroundColor: C.border, marginVertical: 6 }} />
                {b.payroll.by_loc.map((x) => <Row key={x.name} a={`${x.name} (${x.n})`} v={money(x.net)} />)}
              </>
            )}
          </Card>
        )}
        {b && <T style={{ color: C.mid, fontSize: 11.5, textAlign: "center" }}>من الدفتر العام · اسحب لتحت عشان تحدّث</T>}
      </ScrollView>
    </View>
  );
}
