import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { errMsg, sb } from "@/lib/supabase";
import { BlackHead, Btn, Card, T } from "@/lib/ui";
import { C, money } from "@/lib/theme";
import type { Points } from "@/lib/types";

const KIND: Record<string, string> = { earn: "كسبت من طلب", redeem: "استبدلت", refund: "أُعيدت لك (طلب ملغي)", reverse: "خُصمت (طلب مُرجَع)", expire: "انتهت مدتها", adjust: "من باي رسلان" };

/** نقاطي: الرصيد وقيمته، اللي هيخلص قريب، إزاي بتكسب وتستبدل، والتاريخ */
export default function PointsScreen() {
  const ins = useSafeAreaInsets();
  const { profile, tokens } = useApp();
  const [p, setP] = useState<Points | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [cerr, setCerr] = useState<string | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { if (!code) return; const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, [code]);
  const getCode = async () => {
    setCerr(null);
    const { data, error } = await sb.rpc("app_points_code", { p_phone: profile.phone, p_tokens: tokens });
    if (error) return setCerr(errMsg(error));
    setCode(data as { code: string; expires_at: string });
  };
  const left = code ? Math.max(0, Math.round((new Date(code.expires_at).getTime() - Date.now()) / 1000)) : 0;
  const load = async () => { const { data } = await sb.rpc("app_points", { p_phone: profile.phone, p_tokens: tokens }); setP((data ?? null) as Points | null); };
  useEffect(() => { load(); }, [profile.phone, tokens.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title="نقاطي" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 + ins.bottom, gap: 14 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await load(); setBusy(false); }} />}>
        {!p ? <T style={{ color: C.mid }}>جارٍ التحميل…</T>
          : !p.on ? <Card><T>النقاط غير مفعّلة الآن.</T></Card>
          : !p.known ? (
            <Card title="ابدأ اجمع نقاط ⭐">
              <T style={{ fontSize: 13.5 }}>كل {p.earn_per} ج في طلباتك من التطبيق = نقطة، والنقطة بـ {p.point_value} ج. تقدر تستبدل من أول {p.min_redeem} نقطة.</T>
              <T style={{ color: C.mid, fontSize: 12 }}>نقاطك تظهر هنا بعد أول طلب من هذا الموبايل برقمك.</T>
              <Btn y title="اطلب الآن" onPress={() => router.push("/")} />
            </Card>
          ) : (
            <>
              <View style={{ backgroundColor: C.black, borderRadius: 22, padding: 20, gap: 6, alignItems: "center" }}>
                <T style={{ color: "#999", fontSize: 12 }}>رصيدك{p.tier === "vip" ? " · VIP ⭐" : ""}</T>
                <T w="x" style={{ color: C.y, fontSize: 40 }}>{p.balance}</T>
                <T style={{ color: C.white }}>نقطة = {money(p.value ?? 0)}</T>
                {!!p.expiring_30 && <T style={{ color: "#F59E0B", fontSize: 12 }}>⏳ {p.expiring_30} نقطة ستنتهي خلال 30 يوماً</T>}
              </View>
              {!p.no_points && (
                <Card title="في الفرع 🏪">
                  {code && left > 0 ? (
                    <View style={{ alignItems: "center", gap: 6 }}>
                      <T style={{ color: C.mid, fontSize: 12 }}>أظهر هذا الكود للكاشير</T>
                      <T w="x" style={{ fontSize: 42, letterSpacing: 8 }}>{code.code}</T>
                      <T style={{ color: C.mid, fontSize: 12 }}>شغال {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} — يكسبك نقاطاً على الفاتورة ويمكنك الاستبدال به</T>
                      <Btn outline title="كود جديد" onPress={getCode} />
                    </View>
                  ) : (
                    <>
                      <T style={{ fontSize: 13 }}>اشتري من أي فرع واكسب نقاط أو استبدلها: اطلّع الكود وورّيه للكاشير.</T>
                      <Btn y title="اطلّع كود الفرع" onPress={getCode} />
                    </>
                  )}
                  {cerr && <T style={{ color: C.red, fontSize: 12 }}>{cerr}</T>}
                </Card>)}
              {p.no_points && <Card><T style={{ color: C.mid }}>حسابات الجملة لا تكسب نقاطاً.</T></Card>}
              <Card title="كيف تعمل">
                <T style={{ fontSize: 13 }}>• كل {p.earn_per} ج = نقطة{p.tier === "vip" ? ` (وإنت VIP × ${p.vip_mult})` : ""} — تُضاف عند وصول الطلب إليك</T>
                <T style={{ fontSize: 13 }}>• النقطة بـ {p.point_value} ج، وتستبدل من أول {p.min_redeem} نقطة في صفحة تأكيد الطلب</T>
                <T style={{ fontSize: 13 }}>• يمكنك الدفع بالنقاط حتى {p.max_pct}% من الطلب</T>
                <T style={{ fontSize: 13 }}>• النقاط تنتهي بعد {p.expire_months} شهور، والأقدم يُصرف أولاً</T>
              </Card>
              <Card title="التاريخ">
                {(p.history ?? []).map((h, i) => (
                  <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.border }}>
                    <View style={{ flex: 1 }}><T w="b" style={{ fontSize: 13 }}>{KIND[h.kind] ?? h.kind}</T><T style={{ color: C.mid, fontSize: 11 }}>{h.note ?? ""} · {new Date(h.at).toLocaleDateString("ar-EG")}</T></View>
                    <T w="x" style={{ color: h.points > 0 ? C.green : C.red }}>{h.points > 0 ? "+" : ""}{h.points}</T>
                  </View>))}
                {!p.history?.length && <T style={{ color: C.mid }}>لا توجد حركات بعد</T>}
              </Card>
            </>
          )}
      </ScrollView>
    </View>
  );
}
