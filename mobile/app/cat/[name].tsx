import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavBar } from "@/lib/nav";
import { useApp } from "@/lib/store";
import { BlackHead, Chip, Grid, IconBtn, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { healthyOf } from "@/lib/healthy";

const norm = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();
const hit = (ws: string[], m: { name: string; family?: string | null; sub?: string | null }) => { const t = norm(`${m.name} ${m.family ?? ""} ${m.sub ?? ""}`); return ws.every((w) => t.includes(w)); };

const SORTS: [string, string][] = [["", "ترتيب"], ["low", "الأرخص"], ["high", "الأغلى"]];

export default function Cat() {
  const { name, sub: sub0 } = useLocalSearchParams<{ name: string; sub?: string }>();
  const ins = useSafeAreaInsets();
  const { menu, config } = useApp();
  const hl = healthyOf(config);
  const isHealthy = !!hl && hl.name === name;
  const [q, setQ] = useState("");
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [sort, setSort] = useState(0);
  const [sub, setSub] = useState<string | null>(sub0 ?? null);
  // الصنف بيظهر في قسمه الأساسي وكمان في الأقسام الإضافية اللي اتحددتله من الداشبورد
  // الصنف ممكن يبقى في أكتر من قسم فرعي جوه نفس القسم (مزيل عرق + رجالي مثلاً)
  const primarySub = (m: NonNullable<typeof menu>[number]) => (isHealthy ? m.family : (m.family ?? "أصناف") === name ? m.sub : null) ?? null;
  const extraSubs = (m: NonNullable<typeof menu>[number]) => (isHealthy ? [] : (m.also ?? []).filter((a) => a[0] === name && a[1]).map((a) => a[1] as string));
  const subsOf = (m: NonNullable<typeof menu>[number]) => [primarySub(m), ...extraSubs(m)].filter((x): x is string => !!x);
  const inCat = (menu ?? []).filter((m) => (isHealthy ? hl!.test(m) : (m.family ?? "أصناف") === name || !!m.also?.some((a) => a[0] === name)));
  // الأقسام الفرعية جوه القسم بالترتيب اللي جاي من السيستم، والأقسام الإضافية (رجالي / حريمي) الأول
  const extras = [...new Set(inCat.flatMap(extraSubs))];
  const subs = [...new Set([...extras, ...inCat.map(primarySub).filter((x): x is string => !!x)])];
  const ws = norm(q.trim()).split(/\s+/).filter(Boolean);
  let L = inCat.filter((m) => (!sub || subsOf(m).includes(sub)) && (!ws.length || hit(ws, m)) && (!onlyOffers || m.pct > 0));
  if (SORTS[sort][0] === "low") L = [...L].sort((a, b) => a.price - b.price);
  if (SORTS[sort][0] === "high") L = [...L].sort((a, b) => b.price - a.price);
  // البحث جوه القسم بيجيب كمان اللي برّه القسم (تحت عنوان «من أقسام تانية»)
  const inIds = new Set(inCat.map((m) => m.item_id));
  const outside = ws.length ? (menu ?? []).filter((m) => !inIds.has(m.item_id) && hit(ws, m)).slice(0, 60) : [];
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title={name} right={<IconBtn name="cart-outline" onPress={() => router.push("/cart")} />}>
        <Input dark value={q} onChangeText={setQ} placeholder={`ابحث في ${name}...`} style={{ minHeight: 42 }} />
      </BlackHead>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 12 }}>
        <Chip label={`⇅ ${SORTS[sort][1]}`} on={false} onPress={() => setSort((sort + 1) % SORTS.length)} />
        <Chip label="الكل" on={!onlyOffers} onPress={() => setOnlyOffers(false)} />
        <Chip label="عروض" yellow on={false} onPress={() => setOnlyOffers(true)} />
      </ScrollView>
      {subs.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingBottom: 10 }}>
          <Chip label={`كل ${name}`} on={!sub} onPress={() => setSub(null)} />
          {subs.map((x) => <Chip key={x} label={x} on={sub === x} onPress={() => setSub(x)} />)}
        </ScrollView>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 120 + ins.bottom }}>
        <T style={{ color: C.mid, marginBottom: 10, fontSize: 12.5 }}>{L.length} منتج</T>
        {menu && !inCat.length && !outside.length ? <T style={{ color: C.mid, textAlign: "center", marginTop: 40, fontSize: 14 }}>القسم ده قريب — بنجهّز أصنافه 🙌</T> : <Grid items={L} />}
        {!!outside.length && <View style={{ gap: 10, marginTop: 16 }}><T w="x">من أقسام تانية ({outside.length})</T><Grid items={outside} /></View>}
        {!!ws.length && !L.length && !outside.length && !!inCat.length && <T style={{ color: C.mid, textAlign: "center", marginTop: 30 }}>مفيش نتايج لـ "{q}"</T>}
      </ScrollView>
      <NavBar />
    </View>
  );
}
