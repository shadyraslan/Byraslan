import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { BlackHead, Grid, IconBtn, Input, LocBar, T } from "@/lib/ui";
import { sb } from "@/lib/supabase";

const norm = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();
import { BRAND_ICON, C, tint } from "@/lib/theme";
import { healthyOf } from "@/lib/healthy";

export default function Cats() {
  const ins = useSafeAreaInsets();
  const { menu, district, config, profile, tokens, branch } = useApp();
  const [q, setQ] = useState("");
  // اللي العميل اشتراه قبل كده بيطلع الأول في نتايج البحث
  const [bought, setBought] = useState<number[]>([]);
  useEffect(() => {
    if (!branch || (!profile.phone && !tokens.length)) return;
    sb.rpc("app_bought", { p_phone: profile.phone, p_tokens: tokens, p_loc: branch }).then(({ data }) => setBought((data ?? []) as number[]));
  }, [branch, profile.phone, tokens]);
  // كل الأقسام بحسبة واحدة: العدد + صورة القسم (اللي اترفعت من الداشبورد، وإلا صورة حقيقية لأول منتج فيه صورة — مش كارتون)
  const all = useMemo(() => {
    const m = new Map<string, { f: string; n: number; one: NonNullable<typeof menu>[number]; photo?: string; photo2?: string }>();
    for (const it of menu ?? []) {
      const f = it.family ?? "أصناف";
      let x = m.get(f);
      if (!x) { x = { f, n: 0, one: it }; m.set(f, x); }
      x.n++;
      if (it.photo) { if (!x.photo && it.available > 0) x.photo = it.photo; if (!x.photo2) x.photo2 = it.photo; }
    }
    // الأقسام الإضافية للصنف بتتعد كمان
    for (const it of menu ?? []) for (const [f] of it.also ?? []) { const x = m.get(f); if (x && f !== (it.family ?? "أصناف")) x.n++; }
    const list: { f: string; n: number; one?: NonNullable<typeof menu>[number]; photo?: string; photo2?: string; soon?: boolean; sort: number }[] = [];
    const order = new Map((config?.fam_order ?? []).map((x) => [x.name, x.sort]));
    for (const x of m.values()) list.push({ ...x, sort: order.get(x.f) ?? 500 });
    // أقسام بتظهر حتى لو لسه فاضية (مكتوب عليها «قريبًا»)
    for (const x of config?.fam_order ?? []) if (x.always && !m.has(x.name)) list.push({ f: x.name, n: 0, soon: true, sort: x.sort });
    // «أكل صحي ورجيم»: من كل الأقسام بكلمات في الاسم
    const hl = healthyOf(config);
    if (hl) { const hs = (menu ?? []).filter(hl.test); if (hs.length) list.push({ f: hl.name, n: hs.length, one: hs[0], photo: hl.image ?? hs.find((h) => h.photo)?.photo ?? undefined, sort: hl.sort }); }
    list.sort((a, b) => a.sort - b.sort);
    return list.map((x) => ({ ...x, cat: !!config?.fam_images?.[x.f] || (!!hl && x.f === hl.name && !!hl.image), img: config?.fam_images?.[x.f] ?? x.photo ?? x.photo2 }));
  }, [menu, config]);
  // البحث هنا بيدوّر في الأقسام والمنتجات مع بعض: كل كلمة لازم تبقى في الاسم أو القسم
  const ws = norm(q.trim()).split(/\s+/).filter(Boolean);
  const fams = all.filter((x) => !ws.length || ws.every((w) => norm(x.f).includes(w)));
  const rank = new Map(bought.map((id, i) => [id, i]));
  const hits = ws.length ? (menu ?? []).filter((m) => { const t = norm(`${m.name} ${m.family ?? ""}`); return ws.every((w) => t.includes(w)); })
    .sort((a, b) => (rank.get(a.item_id) ?? 1e9) - (rank.get(b.item_id) ?? 1e9) || (b.available > 0 ? 1 : 0) - (a.available > 0 ? 1 : 0)) : [];
  const loading = !!district?.branch && menu == null;
  return (
    <View style={{ flex: 1 }}>
      <BlackHead back={false}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <IconBtn name="menu" onPress={() => router.push("/account")} />
          <IconBtn name="notifications-outline" onPress={() => router.push("/notices")} />
        </View>
        <LocBar />
        <Input dark value={q} onChangeText={setQ} placeholder="ابحث عن منتج أو قسم..." style={{ minHeight: 42 }} />
      </BlackHead>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 120 + ins.bottom, gap: 16 }}>
        {!district?.branch && <T style={{ color: C.mid }}>اختار منطقتك الأول من «التوصيل إلى»</T>}
        {loading && <Loading />}
        {!loading && !!district?.branch && !all.length && <T style={{ color: C.mid, textAlign: "center", marginTop: 30 }}>مفيش أقسام دلوقتي — اسحب لتحت أو جرّب تاني بعد شوية</T>}
        {/* ٣ أقسام في الصف زي بيت الجملة: صورة مربعة صغيرة والاسم تحتها، فالعميل بيشوف أقسام كتير مرة واحدة */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "3.5%", rowGap: 16 }}>
          {!q && !!all.length && (
            <Tile name="العروض" onPress={() => router.push("/offers")}>
              <View style={{ flex: 1, backgroundColor: C.y, alignItems: "center", justifyContent: "center" }}><T w="x" style={{ fontSize: 44, color: C.black }}>%</T></View>
            </Tile>
          )}
          {fams.map(({ f, one, img: im, cat, soon }) => (
            <Tile key={f} name={f} soon={soon} onPress={() => router.push({ pathname: "/cat/[name]", params: { name: f } })}>
              <View style={{ flex: 1, backgroundColor: im ? C.white : tint(f, one?.color), alignItems: "center", justifyContent: "center", padding: im && !cat ? 8 : 0 }}>
                {im ? <Image source={{ uri: im }} style={{ width: "100%", height: "100%" }} resizeMode={cat ? "cover" : "contain"} />
                  : <Text style={{ fontSize: 38 }}>{one?.icon || BRAND_ICON[one?.brand ?? ""] || "🛒"}</Text>}
              </View>
            </Tile>
          ))}
        </View>
        {!!hits.length && <View style={{ gap: 10 }}><T w="x">المنتجات ({hits.length})</T><Grid items={hits.slice(0, 60)} /></View>}
        {!!ws.length && !hits.length && !fams.length && !loading && <T style={{ color: C.mid, textAlign: "center", marginTop: 30 }}>مفيش نتايج لـ "{q}"</T>}
      </ScrollView>
    </View>
  );
}

// شكل مؤقت لحد ما الأقسام توصل (بدل صفحة فاضية)
function Loading() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "3.5%", rowGap: 16 }}>
        {Array.from({ length: 9 }).map((_, i) => <View key={i} style={{ width: "31%", aspectRatio: 1, borderRadius: 16, backgroundColor: "#ECECEC" }} />)}
      </View>
      <T style={{ color: C.mid, textAlign: "center", fontSize: 12.5 }}>بنجهّز الأقسام…</T>
    </View>
  );
}

function Tile({ name, onPress, children, soon }: { name: string; onPress: () => void; children: ReactNode; soon?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ width: "31%", gap: 6 }}>
      <View style={{ aspectRatio: 1, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: C.border, backgroundColor: C.white }}>
        {children}
        {soon && <View style={{ position: "absolute", top: 6, right: 6, backgroundColor: C.black, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 }}><T w="x" style={{ color: C.y, fontSize: 10 }}>قريبًا</T></View>}
      </View>
      <T w="b" style={{ fontSize: 12.5, textAlign: "center", lineHeight: 17 }} numberOfLines={2}>{name}</T>
    </Pressable>
  );
}
