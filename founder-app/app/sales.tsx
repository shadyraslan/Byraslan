import { useState } from "react";
import { View } from "react-native";
import { T } from "@/lib/ui";
import { money } from "@/lib/theme";
import { useIns } from "@/lib/insights";
import { COL, DayBars, HBars, Legend, Split } from "@/lib/charts";
import { Box, Hero, Period, Screen } from "@/lib/screen";

/** المبيعات: كل يوم بالرسم (الفروع / التطبيق / أونلاين تاني) ولكل فرع */
export default function Sales() {
  const [days, setDays] = useState(30);
  const { d, err, load } = useIns(days);
  const sum = (k: "pos" | "app" | "other") => (d?.daily ?? []).reduce((a, x) => a + Number(x[k]), 0);
  const pos = sum("pos"), app = sum("app"), other = sum("other"), tot = pos + app + other;
  return (
    <Screen title="المبيعات" err={err} onRefresh={load}>
      <Period v={days} set={setDays} />
      <Hero label={`مبيعات آخر ${days} يوم`} value={d ? money(tot) : "…"} note={d ? `في المتوسط ${money(tot / days)} في اليوم` : undefined} />
      <Box title="كل يوم">
        {d && <DayBars data={d.daily} />}
        <Legend items={[[COL.pos, "الفروع (الكاشير)"], [COL.app, "تطبيق باي رسلان"], [COL.other, "أونلاين تاني"]]} />
      </Box>
      <Box title="منين جت المبيعات">
        <Split parts={[{ v: pos, c: COL.pos }, { v: app, c: COL.app }, { v: other, c: COL.other }]} />
        <View style={{ gap: 6 }}>
          {[["الفروع (الكاشير)", pos], ["تطبيق باي رسلان", app], ["أونلاين تاني", other]].map(([t, v]) => (
            <View key={t as string} style={{ flexDirection: "row", justifyContent: "space-between" }}><T>{t}</T><T b>{money(v as number)} <T style={{ color: "#888", fontSize: 12 }}>{tot ? ` ${Math.round(((v as number) / tot) * 100)}%` : ""}</T></T></View>
          ))}
        </View>
      </Box>
      {d && (
        <Box title="لكل فرع">
          <HBars rows={d.by_loc.map((x) => ({ label: x.name, v: Number(x.pos) + Number(x.online), sub: `كاشير ${money(x.pos)} (${x.pos_n} فاتورة) · أونلاين ${money(x.online)}` }))} />
        </Box>
      )}
    </Screen>
  );
}
