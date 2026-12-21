import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sb } from "@/lib/supabase";
import { Badge, Btn, Card, Chip, Err, Head, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { DST, ROLE, dm, left, pace, timeUsed } from "@/lib/pm";

type P = { id: number; name: string; goal: string | null; dept: string | null; status: string; starts: string | null; due: string | null; my_role: string | null; managers: string | null; members: number;
  d_total: number; d_done: number; d_waiting: number; d_late: number; t_open: number; t_late: number; progress: number; phase: string | null; next_ms: string | null; next_ms_due: string | null; ms_late: number };
type W = { deliverables: { id: number; project_id: number; project: string; title: string; due: string | null; status: string; late: boolean; last_reply: string | null }[]; tasks: { id: number; project_id: number; project: string; title: string; due: string | null; late: boolean }[] };

/** مشاريعي: كل مشروع بنسبة الإنجاز والمتبقي من الوقت، وفوقها المطلوب مني */
export default function Projects() {
  const ins = useSafeAreaInsets();
  const [list, setList] = useState<P[] | null>(null);
  const [w, setW] = useState<W | null>(null);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // مشروع جديد (المؤسس)
  const [nw, setNw] = useState(false); const [nm, setNm] = useState(""); const [goal, setGoal] = useState(""); const [due, setDue] = useState(""); const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!nm.trim()) { setErr("اكتب اسم المشروع"); return; }
    setBusy(true);
    const t = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Cairo" });
    const { data, error } = await sb.rpc("project_save", { p_id: null, p_name: nm.trim(), p_goal: goal.trim() || null, p_dept: null, p_starts: t, p_due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, p_status: null });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setNw(false); setNm(""); setGoal(""); setDue("");
    router.push({ pathname: "/project", params: { id: String(data) } });
  };
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([sb.rpc("projects_list", { p_all: true }), sb.rpc("my_work")]);
    if (a.error) return setErr(a.error.message);
    setErr(null); setList((a.data ?? []) as P[]); setW(b.data as W);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const shown = (list ?? []).filter((p) => (all ? true : p.status === "active"));
  const mine = w?.deliverables ?? [];
  const late = mine.filter((d) => d.late).length + (w?.tasks ?? []).filter((t) => t.late).length;

  return (
    <View style={{ flex: 1 }}>
      <Head title="المشاريع" sub={list ? `${shown.length} مشروع` : undefined} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} />
        {!nw ? <Btn y title="➕ مشروع جديد" onPress={() => setNw(true)} /> : (
          <Card style={{ gap: 10 }}>
            <T b style={{ fontSize: 16 }}>مشروع جديد</T>
            <Input value={nm} onChangeText={setNm} placeholder="اسم المشروع" />
            <Input value={goal} onChangeText={setGoal} placeholder="الهدف (اختياري)" multiline />
            <Input value={due} onChangeText={setDue} placeholder="آخر ميعاد 2027-01-31 (اختياري)" keyboardType="numbers-and-punctuation" style={{ textAlign: "left" }} />
            <T style={{ color: C.mid, fontSize: 12 }}>بعد ما تعمله تقدر تضيف الأعضاء والمراحل والمهام من صفحة المشروع على الموقع، وتتابعه من هنا</T>
            <View style={{ flexDirection: "row", gap: 8 }}><Btn title="اعمل المشروع" onPress={create} busy={busy} style={{ flex: 1 }} /><Btn outline title="رجوع" onPress={() => setNw(false)} style={{ flex: 1 }} /></View>
          </Card>
        )}
        {!!w && (
          <Card style={{ backgroundColor: C.black, borderColor: C.black }}>
            <T b style={{ color: C.white, fontSize: 16 }}>المطلوب منك</T>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {[[String(mine.length), "مخرجات عليك"], [String((w.tasks ?? []).length), "خطوات مفتوحة"], [String(late), "متأخر"]].map(([v, l], i) => (
                <View key={l} style={{ flex: 1, backgroundColor: "rgba(255,255,255,.08)", borderRadius: 14, padding: 10 }}>
                  <T b style={{ color: i === 2 && late ? "#ff6b6b" : C.y, fontSize: 22 }}>{v}</T><T style={{ color: "#bbb", fontSize: 12 }}>{l}</T>
                </View>
              ))}
            </View>
            {mine.slice(0, 4).map((d) => (
              <Pressable key={d.id} onPress={() => router.push({ pathname: "/project", params: { id: String(d.project_id), item: String(d.id) } })}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.1)" }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: DST[d.status]?.[1] ?? C.mid }} />
                <View style={{ flex: 1 }}><T style={{ color: C.white }} numberOfLines={1}>{d.title}</T><T style={{ color: "#999", fontSize: 11.5 }} numberOfLines={1}>{d.project}</T></View>
                <T style={{ color: d.late ? "#ff6b6b" : "#bbb", fontSize: 12 }}>{left(d.due).t}</T>
              </Pressable>
            ))}
          </Card>
        )}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="النشطة" on={!all} onPress={() => setAll(false)} />
          <Chip label="الكل (والمنتهية)" on={all} onPress={() => setAll(true)} />
        </View>
        {shown.map((p) => {
          const used = timeUsed(p.starts, p.due); const pc = p.status === "active" ? pace(p.progress, used) : null; const l = left(p.due);
          return (
            <Pressable key={p.id} onPress={() => router.push({ pathname: "/project", params: { id: String(p.id) } })}>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <T b style={{ flex: 1, fontSize: 16 }}>{p.name}</T>
                  {p.my_role && <Badge kind="y" t={ROLE[p.my_role] ?? p.my_role} />}
                </View>
                <T style={{ color: C.mid, fontSize: 12.5 }}>{[p.dept, p.phase && `المرحلة: ${p.phase}`, p.managers && `المدير: ${p.managers}`].filter(Boolean).join(" · ")}</T>
                <View style={{ gap: 4 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <T b>الإنجاز {p.progress}%</T>
                    <T style={{ color: l.late && p.status === "active" ? C.red : C.mid, fontSize: 13 }}>{p.status === "done" ? "انتهى ✓" : l.t}</T>
                  </View>
                  <View style={{ height: 10, borderRadius: 5, backgroundColor: C.off, overflow: "hidden" }}>
                    <View style={{ width: `${p.progress}%`, height: "100%", backgroundColor: C.y }} />
                    {used != null && p.status === "active" && <View style={{ position: "absolute", top: 0, bottom: 0, start: `${used}%`, width: 2, backgroundColor: C.black }} />}
                  </View>
                  {used != null && p.status === "active" && <T style={{ color: C.mid, fontSize: 11.5 }}>مرّ من الوقت {used}% (الخط الأسود) · {dm(p.starts)} ← {dm(p.due)}</T>}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {pc && <Badge kind={pc.c === C.green ? "ok" : pc.c === C.red ? "bad" : "wait"} t={pc.t} />}
                  <Badge kind="ok" t={`${p.d_done}/${p.d_total} مخرج`} />
                  {p.d_waiting > 0 && <Badge kind="wait" t={`${p.d_waiting} في انتظار المراجعة`} />}
                  {p.d_late + p.ms_late > 0 && <Badge kind="bad" t={`${p.d_late + p.ms_late} متأخر`} />}
                </View>
                {!!p.next_ms && <T style={{ fontSize: 12.5 }}>◆ المعلم القادم: {p.next_ms} ({dm(p.next_ms_due)})</T>}
              </Card>
            </Pressable>
          );
        })}
        {list && !shown.length && <Card style={{ alignItems: "center", paddingVertical: 26 }}><T b>لا توجد مشاريع</T><T style={{ color: C.mid }}>المشاريع تُفتح من الموقع، وتظهر هنا لكل من في الفريق.</T></Card>}
      </ScrollView>
    </View>
  );
}
