import { useEffect, useState } from "react";
import { View } from "react-native";
import { sb } from "./supabase";
import { T } from "./ui";
import { C } from "./theme";

type Item = { id: number; label: string; from: string; to: string | null; days: number; status: string; by: string | null; note: string | null };
type Book = { year: number; entitled: number; company_days: number; annual_used: number; casual_used: number; casual_cap: number; left: number; casual_left: number; sick_days: number; unpaid_days: number; items: Item[] };
const ST: Record<string, string> = { approved: "اتوافق", pending: "مستني", rejected: "اترفض" };
const d = (s: string) => { const [, m, dd] = s.split("-"); return `${Number(dd)}/${Number(m)}`; };

/** سجل الإجازات: الرصيد من كل نوع + كل إجازة (العارضة جزء من السنوي) */
export function LeaveBook({ user }: { user?: string }) {
  const [b, setB] = useState<Book | null>(null);
  useEffect(() => { sb.rpc("leave_book", { p_user: user ?? null, p_year: null }).then(({ data }) => setB((data as Book) ?? null)); }, [user]);
  if (!b) return null;
  const Cell = ({ t, v, sub, hi }: { t: string; v: number | string; sub?: string; hi?: boolean }) => (
    <View style={{ flex: 1, backgroundColor: hi ? C.y : C.card, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: hi ? C.y : C.border }}>
      <T style={{ color: hi ? C.black : C.mid, fontSize: 12 }}>{t}</T>
      <T b style={{ fontSize: 22, color: hi ? C.black : C.ink }}>{v}</T>
      {!!sub && <T style={{ color: hi ? C.black : C.mid, fontSize: 11.5 }}>{sub}</T>}
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <T b style={{ fontSize: 16 }}>سجل الإجازات {b.year}</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Cell hi t="فاضل سنوي" v={b.left} sub={`من ${b.entitled}${b.company_days ? ` (−${b.company_days} من الشركة)` : ""}`} />
        <Cell t="منها عارضة فاضل" v={b.casual_left} sub={`من ${b.casual_cap}`} />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Cell t="خد سنوي" v={b.annual_used} />
        <Cell t="خد عارضة" v={b.casual_used} />
        <Cell t="مرضي" v={b.sick_days} />
        <Cell t="بدون مرتب" v={b.unpaid_days} />
      </View>
      <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 14, borderWidth: 1, borderColor: C.border }}>
        {b.items.length === 0 && <T style={{ color: C.mid, paddingVertical: 12 }}>مفيش إجازات السنة دي</T>}
        {b.items.map((i) => (
          <View key={i.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, opacity: i.status === "rejected" ? 0.5 : 1 }}>
            <View style={{ flex: 1 }}>
              <T b>{i.label} · {i.days} {i.days === 1 ? "يوم" : "أيام"}</T>
              <T style={{ color: C.mid, fontSize: 12.5 }}>{i.to && i.to !== i.from ? `${d(i.from)} ← ${d(i.to)}` : d(i.from)}{i.by ? ` · ${i.by}` : ""}{i.note ? ` · ${i.note}` : ""}</T>
            </View>
            <T b style={{ fontSize: 12, color: i.status === "approved" ? C.ink : i.status === "pending" ? C.mid : C.red }}>{ST[i.status] ?? i.status}</T>
          </View>
        ))}
      </View>
    </View>
  );
}
