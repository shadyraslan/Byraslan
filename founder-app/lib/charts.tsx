import { Pressable, View } from "react-native";
import { T } from "./ui";
import { C, money } from "./theme";

export const COL = { pos: "#121212", app: "#F5C800", other: "#B9B4A6" };
const short = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}م` : Math.abs(n) >= 1e3 ? `${Math.round(n / 1e3)}ك` : String(Math.round(n)));

/** أعمدة متراكبة لكل يوم (فروع + تطبيق + أونلاين تاني) */
export function DayBars({ data, h = 150 }: { data: { d: string; pos: number; app: number; other: number }[]; h?: number }) {
  const max = Math.max(1, ...data.map((x) => Number(x.pos) + Number(x.app) + Number(x.other)));
  const gap = data.length > 40 ? 1 : data.length > 20 ? 2 : 4;
  const every = Math.ceil(data.length / 6);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", height: h, gap }}>
        {data.map((x) => {
          const tot = Number(x.pos) + Number(x.app) + Number(x.other);
          return (
            <View key={x.d} style={{ flex: 1, height: Math.max(2, (tot / max) * h), borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: "hidden", backgroundColor: tot ? undefined : "#EEECE6" }}>
              {tot > 0 && <View style={{ flex: Number(x.app), backgroundColor: COL.app }} />}
              {tot > 0 && <View style={{ flex: Number(x.other), backgroundColor: COL.other }} />}
              {tot > 0 && <View style={{ flex: Number(x.pos), backgroundColor: COL.pos }} />}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", marginTop: 6 }}>
        {data.map((x, i) => <View key={x.d} style={{ flex: 1, alignItems: "center" }}>{i % every === 0 && <T style={{ fontSize: 10, color: C.mid }}>{Number(x.d.slice(8, 10))}/{Number(x.d.slice(5, 7))}</T>}</View>)}
      </View>
      <T style={{ position: "absolute", top: -2, left: 0, fontSize: 10.5, color: C.mid }}>{short(max)}</T>
    </View>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
      {items.map(([c, t]) => <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} /><T style={{ fontSize: 12.5, color: "#555" }}>{t}</T></View>)}
    </View>
  );
}

/** أشرطة أفقية للمقارنة (فرع، موظف، صنف…) */
export function HBars({ rows, color = COL.pos, fmt = money }: { rows: { label: string; v: number; sub?: string; onPress?: () => void }[]; color?: string; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(Number(r.v))));
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <Pressable key={r.label} disabled={!r.onPress} onPress={r.onPress} style={{ gap: 5 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>{r.label}{r.onPress ? " ‹" : ""}</T>
            <T b style={{ fontSize: 14 }}>{fmt(Number(r.v))}</T>
          </View>
          <View style={{ height: 9, borderRadius: 5, backgroundColor: "#F0EEE8", overflow: "hidden" }}>
            <View style={{ width: `${Math.max(2, (Math.abs(Number(r.v)) / max) * 100)}%`, height: "100%", borderRadius: 5, backgroundColor: color }} />
          </View>
          {!!r.sub && <T style={{ fontSize: 11.5, color: C.mid }}>{r.sub}</T>}
        </Pressable>
      ))}
    </View>
  );
}

/** مربع رقم صغير */
export function Kpi({ t, v, tone }: { t: string; v: string; tone?: "good" | "bad" }) {
  return (
    <View style={{ flexBasis: "47%", flexGrow: 1, backgroundColor: C.white, borderRadius: 16, padding: 14, gap: 4 }}>
      <T style={{ color: C.mid, fontSize: 12.5 }}>{t}</T>
      <T b style={{ fontSize: 20, color: tone === "bad" ? C.red : tone === "good" ? C.green : C.black }}>{v}</T>
    </View>
  );
}

/** حصة كل جزء من الكل في شريط واحد */
export function Split({ parts }: { parts: { v: number; c: string }[] }) {
  const tot = parts.reduce((a, p) => a + Math.max(0, Number(p.v)), 0);
  return (
    <View style={{ flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", backgroundColor: "#EEECE6" }}>
      {tot > 0 && parts.map((p, i) => <View key={i} style={{ flex: Math.max(0, Number(p.v)), backgroundColor: p.c }} />)}
    </View>
  );
}
