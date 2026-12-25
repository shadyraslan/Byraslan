import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { errMsg, sb } from "@/lib/supabase";
import { Btn, Chip, Err, Input, Ok, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { Box, Screen } from "@/lib/screen";

type P = { id: string; name: string; job: string | null; loc: string | null };
type R = { t: "penalty" | "reward"; id: number; at: string; name: string; what: string; reason: string | null; status: string };
type D = { rules: { id: number; name: string }[]; recent: R[] };

/** جزاءات ومكافآت — من تطبيق شادي */
export default function Discipline() {
  const [d, setD] = useState<D | null>(null);
  const [people, setPeople] = useState<P[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  // من ملف الموظف: الموظف والنوع جايين جاهزين
  const prm = useLocalSearchParams<{ who?: string; name?: string; job?: string; loc?: string; mode?: string }>();
  const [mode, setMode] = useState<"penalty" | "reward">(prm.mode === "penalty" ? "penalty" : "reward");
  const [q, setQ] = useState("");
  const [who, setWho] = useState<P | null>(prm.who && prm.name ? { id: prm.who, name: prm.name, job: prm.job || null, loc: prm.loc || null } : null);
  const [rule, setRule] = useState<number | "money" | "rest" | null>(null);
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([sb.rpc("founder_discipline"), sb.rpc("buddy_list")]);
    if (a.error) return setErr(errMsg(a.error));
    setD(a.data as D); setPeople((b.data as P[]) ?? []);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const shown = useMemo(() => people.filter((p) => !q.trim() || p.name.includes(q.trim())).slice(0, 12), [people, q]);
  const recent = useMemo(() => [...(d?.recent ?? [])].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30), [d]);
  const reset = () => { setWho(null); setRule(null); setAmount(""); setDays("1"); setReason(""); setQ(""); };

  const send = async () => {
    setErr(null); setOk(null);
    if (!who) return setErr("اختار الموظف");
    if (!reason.trim()) return setErr("اكتب السبب");
    setBusy(true);
    let error: unknown = null;
    if (mode === "reward") {
      if (!(Number(amount) > 0)) { setBusy(false); return setErr("اكتب المبلغ"); }
      ({ error } = await sb.rpc("reward_give", { p_user: who.id, p_amount: Number(amount), p_reason: reason.trim() }));
    } else if (typeof rule === "number") {
      ({ error } = await sb.rpc("penalty_issue", { p_user: who.id, p_rule: rule, p_day: new Date().toISOString().slice(0, 10), p_reason: reason.trim() }));
    } else if (rule === "money" || rule === "rest") {
      ({ error } = await sb.rpc("penalty_issue_custom", { p_user: who.id, p_kind: rule, p_amount: rule === "money" ? Number(amount) : null, p_rest_days: rule === "rest" ? Number(days) : null, p_day: new Date().toISOString().slice(0, 10), p_reason: reason.trim() }));
    } else { setBusy(false); return setErr("اختار الجزاء"); }
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setOk(mode === "reward" ? `اتبعتت مكافأة لـ ${who.name}` : `اتسجّل جزاء على ${who.name}`);
    reset(); load();
  };

  return (
    <Screen title="جزاءات ومكافآت" err={err} onRefresh={load}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="🎉 مكافأة" on={mode === "reward"} onPress={() => { setMode("reward"); setRule(null); }} />
        <Chip label="⚠️ جزاء" on={mode === "penalty"} onPress={() => setMode("penalty")} />
      </View>
      <Ok t={ok} />

      <Box title="الموظف">
        {who ? (
          <Pressable onPress={() => setWho(null)} style={{ backgroundColor: C.y, borderRadius: 14, padding: 12, flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}><T b style={{ color: C.black }}>{who.name}</T><T style={{ color: C.black, fontSize: 12.5 }}>{[who.job, who.loc].filter(Boolean).join(" · ")}</T></View>
            <T style={{ color: C.black, fontSize: 12.5 }}>غيّر</T>
          </Pressable>
        ) : (
          <>
            <Input value={q} onChangeText={setQ} placeholder="اكتب الاسم" />
            {shown.map((p) => (
              <Pressable key={p.id} onPress={() => setWho(p)} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <T b>{p.name}</T><T style={{ color: C.mid, fontSize: 12.5 }}>{[p.job, p.loc].filter(Boolean).join(" · ")}</T>
              </Pressable>
            ))}
          </>
        )}
      </Box>

      {mode === "penalty" && (
        <Box title="الجزاء">
          <T style={{ color: C.mid, fontSize: 12.5 }}>من اللايحة (بيتطبق حسب عدد المرات):</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(d?.rules ?? []).map((r) => <Chip key={r.id} label={r.name} on={rule === r.id} onPress={() => setRule(r.id)} />)}
          </View>
          <T style={{ color: C.mid, fontSize: 12.5, marginTop: 6 }}>أو جزاء خاص:</T>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="خصم مبلغ" on={rule === "money"} onPress={() => setRule("money")} />
            <Chip label="خصم أيام راحة" on={rule === "rest"} onPress={() => setRule("rest")} />
          </View>
          {rule === "money" && <Input value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} placeholder="المبلغ بالجنيه" keyboardType="numeric" />}
          {rule === "rest" && <Input value={days} onChangeText={(t) => setDays(t.replace(/\D/g, "").slice(0, 1))} placeholder="عدد الأيام (١ لـ ٨)" keyboardType="number-pad" />}
        </Box>
      )}
      {mode === "reward" && (
        <Box title="المكافأة">
          <Input value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} placeholder="المبلغ بالجنيه" keyboardType="numeric" />
          <T style={{ color: C.mid, fontSize: 12.5 }}>بتنزل مع مرتب الشهر ده (أو الجاي لو الشهر ده اتعتمد)، والموظف بتوصله رسالة.</T>
        </Box>
      )}

      <Box title="السبب">
        <Input value={reason} onChangeText={setReason} placeholder={mode === "reward" ? "مثلاً: شغل ممتاز في افتتاح الفرع" : "مثلاً: اتأخر ساعة من غير إذن"} multiline />
        <Btn y title={mode === "reward" ? "ادّي المكافأة" : "سجّل الجزاء"} onPress={send} busy={busy} />
      </Box>

      <Box title="آخر الجزاءات والمكافآت">
        {recent.map((r) => (
          <View key={`${r.t}${r.id}`} style={{ flexDirection: "row", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, opacity: r.status === "cancelled" ? 0.5 : 1 }}>
            <T style={{ fontSize: 18 }}>{r.t === "reward" ? "🎉" : "⚠️"}</T>
            <View style={{ flex: 1 }}>
              <T b>{r.name} · {r.what}</T>
              <T style={{ color: C.mid, fontSize: 12.5 }}>{new Date(r.at).toLocaleDateString("ar-EG", { day: "numeric", month: "short" })}{r.reason ? ` · ${r.reason}` : ""}{r.status === "proposed" ? " · مستني اعتماد" : ""}</T>
            </View>
          </View>
        ))}
        {!recent.length && <T style={{ color: C.mid }}>مفيش لسه</T>}
      </Box>
    </Screen>
  );
}
