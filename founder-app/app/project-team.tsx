import { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { errMsg, sb } from "@/lib/supabase";
import { Btn, Chip, Input, Ok, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { Box, Screen } from "@/lib/screen";

type M = { user_id: string; name: string; job: string | null; role: "manager" | "member" | "viewer"; open: number };
type Ph = { id: number; name: string; starts: string | null; due: string | null; sort: number; total: number; done: number };
type P = { id: string; name: string; job: string | null };
const ROLE: Record<M["role"], string> = { manager: "مدير", member: "عضو", viewer: "متابع" };

/** فريق المشروع ومراحله */
export default function ProjectTeam() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const pid = Number(id);
  const [d, setD] = useState<{ can_edit: boolean; members: M[]; phases: Ph[] } | null>(null);
  const [people, setPeople] = useState<P[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [ph, setPh] = useState({ id: null as number | null, name: "", starts: "", due: "" });

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([sb.rpc("project_team", { p: pid }), sb.rpc("buddy_list")]);
    if (a.error) return setErr(errMsg(a.error));
    setErr(null); setD(a.data); setPeople((b.data as P[]) ?? []);
  }, [pid]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (p: PromiseLike<{ error: unknown }>, msg: string) => { const { error } = await p; if (error) return setErr(errMsg(error)); setOk(msg); load(); };
  const shown = useMemo(() => people.filter((p) => q.trim() && p.name.includes(q.trim()) && !d?.members.some((m) => m.user_id === p.id)).slice(0, 8), [people, q, d]);
  const edit = !!d?.can_edit;
  const dateOk = (s: string) => !s || /^\d{4}-\d{2}-\d{2}$/.test(s);

  return (
    <Screen title="الفريق والمراحل" sub={name} err={err} onRefresh={load}>
      <Ok t={ok} />
      <Box title={`الفريق (${d?.members.length ?? 0})`}>
        {d?.members.map((m) => (
          <View key={m.user_id} style={{ gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1 }}><T b>{m.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{[m.job, m.open ? `${m.open} مطلوب منه` : null].filter(Boolean).join(" · ")}</T></View>
              {!edit && <T b style={{ fontSize: 12.5 }}>{ROLE[m.role]}</T>}
            </View>
            {edit && (
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                {(["manager", "member", "viewer"] as const).map((r) => <Chip key={r} label={ROLE[r]} on={m.role === r} onPress={() => m.role !== r && run(sb.rpc("project_member_set", { p_project: pid, p_user: m.user_id, p_role: r }), `${m.name} بقى ${ROLE[r]}`)} />)}
                <Chip label="شيله" on={false} onPress={() => Alert.alert("تشيله من المشروع؟", m.name, [{ text: "لا" }, { text: "شيله", style: "destructive", onPress: () => run(sb.rpc("project_member_set", { p_project: pid, p_user: m.user_id, p_role: null }), `اتشال ${m.name}`) }])} />
              </View>
            )}
          </View>
        ))}
        {edit && (
          <>
            <Input value={q} onChangeText={setQ} placeholder="ضيف حد: اكتب اسمه" />
            {shown.map((p) => (
              <Pressable key={p.id} onPress={() => { setQ(""); run(sb.rpc("project_member_set", { p_project: pid, p_user: p.id, p_role: "member" }), `اتضاف ${p.name}`); }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <T b>＋ {p.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{p.job ?? ""}</T>
              </Pressable>
            ))}
          </>
        )}
      </Box>

      <Box title={`المراحل (${d?.phases.length ?? 0})`}>
        {d?.phases.map((x, i) => (
          <Pressable key={x.id} disabled={!edit} onPress={() => setPh({ id: x.id, name: x.name, starts: x.starts ?? "", due: x.due ?? "" })} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: x.total && x.done === x.total ? C.y : C.chip, alignItems: "center", justifyContent: "center" }}><T b style={{ fontSize: 12, color: x.total && x.done === x.total ? C.black : C.ink }}>{i + 1}</T></View>
              <T b style={{ flex: 1 }}>{x.name}</T>
              <T style={{ color: C.mid, fontSize: 12.5 }}>{x.done}/{x.total}</T>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.chip, overflow: "hidden" }}><View style={{ width: `${x.total ? (x.done / x.total) * 100 : 0}%`, height: 6, backgroundColor: C.y }} /></View>
            {(x.starts || x.due) && <T style={{ color: C.mid, fontSize: 12 }}>{x.starts ?? "—"} ← {x.due ?? "—"}</T>}
          </Pressable>
        ))}
        {!d?.phases.length && <T style={{ color: C.mid }}>مفيش مراحل لسه</T>}
        {edit && (
          <View style={{ gap: 8, marginTop: 8 }}>
            <T b>{ph.id ? "تعديل المرحلة" : "مرحلة جديدة"}</T>
            <Input value={ph.name} onChangeText={(t) => setPh({ ...ph, name: t })} placeholder="اسم المرحلة" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Input value={ph.starts} onChangeText={(t) => setPh({ ...ph, starts: t })} placeholder="تبدأ 2027-01-01" style={{ flex: 1 }} />
              <Input value={ph.due} onChangeText={(t) => setPh({ ...ph, due: t })} placeholder="تخلص 2027-01-31" style={{ flex: 1 }} />
            </View>
            <Btn y title={ph.id ? "احفظ المرحلة" : "ضيف المرحلة"} onPress={() => {
              if (ph.name.trim().length < 2) return setErr("اكتب اسم المرحلة");
              if (!dateOk(ph.starts) || !dateOk(ph.due)) return setErr("التاريخ بالشكل ده: 2027-01-31");
              run(sb.rpc("phase_save", { p_id: ph.id, p_project: pid, p_name: ph.name.trim(), p_starts: ph.starts || null, p_due: ph.due || null, p_sort: ph.id ? (d?.phases.find((x) => x.id === ph.id)?.sort ?? 0) : (d?.phases.length ?? 0) + 1, p_remove: false }), "المرحلة اتحفظت");
              setPh({ id: null, name: "", starts: "", due: "" });
            }} />
            {!!ph.id && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Btn outline title="إلغاء" onPress={() => setPh({ id: null, name: "", starts: "", due: "" })} style={{ flex: 1 }} />
                <Btn outline danger title="امسح المرحلة" onPress={() => { run(sb.rpc("phase_save", { p_id: ph.id, p_project: pid, p_name: ph.name, p_starts: null, p_due: null, p_sort: 0, p_remove: true }), "المرحلة اتشالت"); setPh({ id: null, name: "", starts: "", due: "" }); }} style={{ flex: 1 }} />
              </View>
            )}
          </View>
        )}
      </Box>
    </Screen>
  );
}
