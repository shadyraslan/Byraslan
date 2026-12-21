import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { sb, errMsg } from "@/lib/supabase";
import { Err, Head, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { MonthGrid } from "@/lib/monthgrid";
import { dayLabel, time12, ymd } from "@/lib/when";

type It = { d: string; tm: string | null; kind: "todo" | "task" | "deliverable" | "shift" | "off" | "leave"; id: number | null; title: string; sub: string | null; done: boolean; project_id: number | null; late: boolean };
type Und = { id: number; title: string; sub: string | null; d: string | null; tm: string | null; late: boolean };
const IC: Record<It["kind"], keyof typeof Ionicons.glyphMap> = { todo: "checkbox-outline", task: "git-branch-outline", deliverable: "cube-outline", shift: "time-outline", off: "cafe-outline", leave: "airplane-outline" };

/** تقويمي ومهامي: مهامي + مهام المشاريع + ورديتي وراحتي وإجازاتي في مكان واحد */
export default function Calendar() {
  const ins = useSafeAreaInsets();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(ymd(new Date()));
  const [items, setItems] = useState<It[]>([]);
  const [und, setUnd] = useState<Und[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const from = ymd(new Date(month.getFullYear(), month.getMonth(), 1));
    const to = ymd(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    const { data, error } = await sb.rpc("my_calendar", { p_from: from, p_to: to });
    if (error) return setErr(errMsg(error));
    setErr(null); setItems(data.items ?? []); setUnd(data.undated ?? []);
  }, [month]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const dots = useMemo(() => { const r: Record<string, number> = {}; items.forEach((x) => { if (["todo", "task", "deliverable"].includes(x.kind) && !x.done) r[x.d] = (r[x.d] ?? 0) + 1; }); return r; }, [items]);
  const offs = useMemo(() => { const r: Record<string, boolean> = {}; items.forEach((x) => { if (x.kind === "off" || x.kind === "leave") r[x.d] = true; }); return r; }, [items]);
  const day = items.filter((x) => x.d === sel);

  const toggle = async (id: number, done: boolean) => {
    setItems((l) => l.map((x) => (x.kind === "todo" && x.id === id ? { ...x, done } : x))); setUnd((l) => (done ? l.filter((x) => x.id !== id) : l));
    const { error } = await sb.rpc("todo_done", { p_id: id, p_done: done }); if (error) setErr(errMsg(error)); load();
  };
  const open = (x: It) => {
    if (x.kind === "todo" && x.id) router.push({ pathname: "/todo", params: { id: String(x.id) } });
    else if (x.project_id) router.push({ pathname: "/project", params: { id: String(x.project_id) } });
  };

  const Row = ({ x }: { x: It }) => {
    const info = x.kind === "shift" || x.kind === "off" || x.kind === "leave";
    return (
      <Pressable onPress={() => open(x)} disabled={info} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
        {x.kind === "todo" && x.id
          ? <Pressable hitSlop={10} onPress={() => toggle(x.id!, !x.done)}><Ionicons name={x.done ? "checkbox" : "square-outline"} size={24} color={x.done ? C.y : C.mid} /></Pressable>
          : <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: info ? C.chip : C.black, alignItems: "center", justifyContent: "center" }}><Ionicons name={IC[x.kind]} size={17} color={info ? C.mid : C.y} /></View>}
        <View style={{ flex: 1 }}>
          <T b={!info} style={{ fontSize: 15, color: x.done ? C.mid : C.ink, textDecorationLine: x.done ? "line-through" : "none" }}>{x.title}</T>
          {!!x.sub && <T style={{ color: C.mid, fontSize: 12.5 }} numberOfLines={2}>{x.sub}</T>}
        </View>
        {x.tm && x.kind === "todo" ? <T b style={{ fontSize: 13, color: x.late ? C.red : C.ink }}>{time12(x.tm)}</T> : x.late ? <T b style={{ fontSize: 12, color: C.red }}>متأخرة</T> : null}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Head title="تقويمي ومهامي" sub="مهامك والمشاريع والورديات في مكان واحد" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await load(); setBusy(false); }} />}>
        <Err t={err} />
        <View style={{ backgroundColor: C.card, borderRadius: 20, padding: 12 }}>
          <MonthGrid month={month} setMonth={setMonth} sel={sel} onSel={setSel} dots={dots} offs={offs} />
        </View>

        <View style={{ backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
          <T b style={{ fontSize: 16, marginBottom: 2 }}>{dayLabel(sel)}</T>
          {day.length === 0 ? <T style={{ color: C.mid, paddingVertical: 12 }}>مفيش حاجة اليوم ده</T> : day.map((x, i) => <Row key={`${x.kind}${x.id}${i}`} x={x} />)}
        </View>

        {und.length > 0 && (
          <View style={{ backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
            <T b style={{ fontSize: 16, marginBottom: 2 }}>مهام من غير ميعاد أو فات ميعادها</T>
            {und.map((u) => (
              <Pressable key={u.id} onPress={() => router.push({ pathname: "/todo", params: { id: String(u.id) } })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <Pressable hitSlop={10} onPress={() => toggle(u.id, true)}><Ionicons name="square-outline" size={24} color={C.mid} /></Pressable>
                <View style={{ flex: 1 }}>
                  <T b style={{ fontSize: 15 }}>{u.title}</T>
                  {!!u.sub && <T style={{ color: C.mid, fontSize: 12.5 }} numberOfLines={1}>{u.sub}</T>}
                </View>
                {u.d && <T b style={{ fontSize: 12, color: C.red }}>{dayLabel(u.d)}</T>}
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <Pressable onPress={() => router.push({ pathname: "/todo", params: { d: sel } })}
        style={{ position: "absolute", bottom: 20 + ins.bottom, left: 20, height: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: C.y, flexDirection: "row", alignItems: "center", gap: 8, elevation: 4 }}>
        <Ionicons name="add" size={24} color={C.black} /><T b style={{ color: C.black, fontSize: 16 }}>مهمة</T>
      </Pressable>
    </View>
  );
}
