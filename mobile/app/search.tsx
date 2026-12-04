import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavBar } from "@/lib/nav";
import { useApp } from "@/lib/store";
import { sb } from "@/lib/supabase";
import { BlackHead, Chip, Grid, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";

const norm = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();

export default function Search() {
  const ins = useSafeAreaInsets();
  const { menu, profile, tokens, branch } = useApp();
  const [q, setQ] = useState("");
  // «اشتريته قبل كده»: الأصناف اللي العميل طلبها قبل كده (برقمه أو بأرقام طلباته على الموبايل)
  const [bought, setBought] = useState<number[]>([]);
  useEffect(() => {
    if (!branch || (!profile.phone && !tokens.length)) return;
    sb.rpc("app_bought", { p_phone: profile.phone, p_tokens: tokens, p_loc: branch }).then(({ data }) => setBought((data ?? []) as number[]));
  }, [branch, profile.phone, tokens]);
  const v = norm(q.trim());
  const ws = v.split(/\s+/).filter(Boolean);
  const rank = new Map(bought.map((id, i) => [id, i]));
  const mine = bought.map((id) => (menu ?? []).find((m) => m.item_id === id)).filter((m): m is NonNullable<typeof m> => !!m);
  // كل كلمة لازم تبقى في الاسم، واللي اشتراه قبل كده بيطلع الأول
  const L = v ? (menu ?? []).filter((m) => { const t = norm(`${m.name} ${m.family ?? ""}`); return ws.every((w) => t.includes(w)); })
    .sort((a, b) => (rank.get(a.item_id) ?? 1e9) - (rank.get(b.item_id) ?? 1e9)) : [];
  const fams = [...new Set((menu ?? []).map((m) => m.family ?? "أصناف"))];
  const catHits = v ? fams.filter((f) => norm(f).includes(v)) : [];
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title="البحث">
        <Input dark value={q} onChangeText={setQ} placeholder="ابحث عن أي منتج..." autoFocus returnKeyType="search" style={{ minHeight: 44 }} />
      </BlackHead>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 + ins.bottom, gap: 14 }} keyboardShouldPersistTaps="handled">
        {!v && !!mine.length && (
          <View style={{ gap: 10 }}>
            <T w="x">🛍️ اشتريته قبل كده</T>
            <Grid items={mine.slice(0, 12)} />
          </View>
        )}
        {!v && (
          <View style={{ gap: 10 }}>
            <T w="x">🔥 الأكثر بحثاً</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{fams.map((f) => <Chip key={f} label={f} on={false} onPress={() => setQ(f)} />)}</View>
          </View>
        )}
        {!!catHits.length && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {catHits.map((f) => <Chip key={f} label={`📂 ${f}`} on onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f } })} />)}
          </View>
        )}
        {v && !L.length ? <T style={{ color: C.mid, textAlign: "center", marginTop: 30 }}>مفيش نتايج لـ "{q}"</T> : <Grid items={L} />}
      </ScrollView>
      <NavBar />
    </View>
  );
}
