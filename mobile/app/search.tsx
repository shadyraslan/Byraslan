import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavBar } from "@/lib/nav";
import { useApp } from "@/lib/store";
import { sb } from "@/lib/supabase";
import { BlackHead, Chip, Grid, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { searchMenu } from "@/lib/search";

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
  const L = v ? searchMenu(menu ?? [], q, (a, b) => (rank.get(a.item_id) ?? 1e9) - (rank.get(b.item_id) ?? 1e9)) : [];
  const fams = [...new Set((menu ?? []).map((m) => m.family ?? "أصناف"))];
  // اقتراحات: الأقسام والأقسام الفرعية اللي فيها الكلمة + أول أسامي منتجات
  const subs = [...new Set((menu ?? []).filter((m) => m.sub).map((m) => `${m.family ?? "أصناف"}›${m.sub}`))];
  const catHits = v ? fams.filter((f) => norm(f).split(/\s+/).some((x) => x.startsWith(v) || x.replace(/^(و?ال)/, "").startsWith(v))) : [];
  const subHits = v ? subs.filter((s) => norm(s.split("›")[1]).split(/\s+/).some((x) => x.startsWith(v) || x.replace(/^(و?ال)/, "").startsWith(v))).slice(0, 6) : [];
  const sugg = [...new Set(L.slice(0, 6).map((m) => m.name))];
  // «الطلب المفقود»: بحث من غير نتيجة بيتسجّل (بعد ما يبطّل كتابة)، و«اطلبه مننا» بيسجّله كطلب صريح
  const [asked, setAsked] = useState<string | null>(null);
  const none = !!v && v.length >= 3 && !L.length;
  useEffect(() => {
    if (!none) return;
    const t = setTimeout(() => { sb.rpc("lost_demand_log", { p_source: "app_search", p_loc: branch ?? null, p_text: q.trim(), p_phone: profile.phone ?? null }).then(() => {}, () => {}); }, 2500);
    return () => clearTimeout(t);
  }, [none, q, branch, profile.phone]);
  const ask = async () => {
    await sb.rpc("lost_demand_log", { p_source: "app_request", p_loc: branch ?? null, p_text: q.trim(), p_phone: profile.phone ?? null });
    setAsked(q.trim());
  };
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title="البحث">
        <Input dark value={q} onChangeText={setQ} placeholder="ابحث عن أي منتج..." autoFocus returnKeyType="search" style={{ minHeight: 44 }} />
      </BlackHead>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 + ins.bottom, gap: 14 }} keyboardShouldPersistTaps="handled">
        {!v && !!mine.length && (
          <View style={{ gap: 10 }}>
            <T w="x">🛍️ اشتريته من قبل</T>
            <Grid items={mine.slice(0, 12)} />
          </View>
        )}
        {!v && (
          <View style={{ gap: 10 }}>
            <T w="x">🔥 الأكثر بحثاً</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{fams.map((f) => <Chip key={f} label={f} on={false} onPress={() => setQ(f)} />)}</View>
          </View>
        )}
        {!!v && (!!catHits.length || !!subHits.length || !!sugg.length) && (
          <View style={{ backgroundColor: C.white, borderRadius: 14, padding: 10, gap: 6, borderWidth: 1, borderColor: C.border }}>
            {(!!catHits.length || !!subHits.length) && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {catHits.map((f) => <Chip key={f} label={`📂 ${f}`} on onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f } })} />)}
                {subHits.map((s) => { const [f, sub] = s.split("›"); return <Chip key={s} label={`📂 ${sub}`} on onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f, sub } })} />; })}
              </View>
            )}
            {sugg.map((n) => (
              <Pressable key={n} onPress={() => setQ(n)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}>
                <Ionicons name="search" size={14} color={C.mid} />
                <T style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>{n}</T>
              </Pressable>
            ))}
          </View>
        )}
        {!!v && !!L.length && <T w="x">{L.length} نتيجة لـ «{q.trim()}»</T>}
        {v && !L.length ? (
          <View style={{ alignItems: "center", gap: 12, marginTop: 30 }}>
            <T style={{ color: C.mid, textAlign: "center" }}>لا توجد نتائج لـ "{q}"</T>
            {asked === q.trim()
              ? <T w="x" style={{ textAlign: "center" }}>✓ وصلنا طلبك، هنحاول نوفّره قريب</T>
              : <Pressable onPress={ask} style={{ backgroundColor: C.black, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 12 }}><T w="x" style={{ color: C.white }}>مش لاقي اللي عايزه؟ اطلبه مننا</T></Pressable>}
          </View>
        ) : <Grid items={L} />}
      </ScrollView>
      <NavBar />
    </View>
  );
}
