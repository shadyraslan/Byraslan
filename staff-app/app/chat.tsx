import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { errMsg, sb } from "@/lib/supabase";
import { Btn, Card, Chip, Err, Head, Input, T } from "@/lib/ui";
import { C } from "@/lib/theme";

type R = { id: number; kind: string; title: string; mine: boolean; last_at: string; last: string | null; last_by: string | null; last_files: number; unread: number; write: boolean };
type P = { id: string; name: string; job: string | null };
const IC: Record<string, keyof typeof Ionicons.glyphMap> = { dm: "person-circle-outline", group: "people-circle-outline", loc: "storefront-outline", managers: "briefcase-outline", all: "megaphone-outline" };
const when = (s: string) => { const d = new Date(s); const t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("ar-EG", { day: "numeric", month: "numeric" }); };

/** المحادثات: فردي، وجروب الفرع/المصنع، والمديرين، وكل الشركة، والجروبات */
export default function Chat() {
  const ins = useSafeAreaInsets();
  const [rooms, setRooms] = useState<R[] | null>(null);
  const [mode, setMode] = useState<"list" | "new" | "group">("list");
  const [people, setPeople] = useState<P[]>([]);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [others, setOthers] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { const { data, error } = await sb.rpc("chat_my_rooms"); if (error) setErr(errMsg(error)); else setRooms((data ?? []) as R[]); }, []);
  useFocusEffect(useCallback(() => { load(); const iv = setInterval(load, 10000); return () => clearInterval(iv); }, [load]));
  const loadPeople = async () => {
    if (people.length) return;
    const { data: u } = await sb.auth.getUser();
    const { data } = await sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).neq("id", u.user?.id ?? "").order("name");
    setPeople((data ?? []) as P[]);
  };
  const shown = useMemo(() => people.filter((p) => !q.trim() || p.name.includes(q.trim()) || (p.job ?? "").includes(q.trim())).slice(0, 60), [people, q]);
  const openDm = async (u: string) => {
    const { data, error } = await sb.rpc("chat_open_dm", { p_user: u });
    if (error) return setErr(errMsg(error));
    setMode("list"); setQ(""); router.push({ pathname: "/room", params: { id: String(data) } });
  };
  const makeGroup = async () => {
    const { data, error } = await sb.rpc("chat_group_save", { p_id: null, p_title: title, p_users: pick });
    if (error) return setErr(errMsg(error));
    setMode("list"); setPick([]); setTitle(""); router.push({ pathname: "/room", params: { id: String(data) } });
  };
  const mine = (rooms ?? []).filter((r) => r.mine);
  const oth = (rooms ?? []).filter((r) => !r.mine);

  const Row = ({ r }: { r: R }) => (
    <Pressable onPress={() => router.push({ pathname: "/room", params: { id: String(r.id), t: r.title } })}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border }}>
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: r.kind === "dm" ? C.ySoft : C.black, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={IC[r.kind] ?? "chatbubble-outline"} size={26} color={r.kind === "dm" ? C.black : C.y} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T b numberOfLines={1} style={{ flex: 1 }}>{r.title}</T>
          <T style={{ fontSize: 11.5, color: r.unread ? C.green : C.mid }}>{when(r.last_at)}</T>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <T numberOfLines={1} style={{ flex: 1, color: C.mid, fontSize: 13 }}>{r.last ? `${r.kind !== "dm" && r.last_by ? `${r.last_by}: ` : ""}${r.last}` : r.last_files ? "📎 صورة" : "لا توجد رسائل بعد"}</T>
          {r.unread > 0 && r.mine && <View style={{ backgroundColor: C.green, borderRadius: 11, minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}><T b style={{ color: C.white, fontSize: 12 }}>{r.unread}</T></View>}
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      <Head title="المحادثات" right={mode === "list" ? <Pressable onPress={() => { setMode("new"); loadPeople(); }}><Ionicons name="create-outline" size={24} color={C.white} /></Pressable> : undefined} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 10, paddingBottom: 40 + ins.bottom }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Err t={err} />
        {mode === "list" && (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Btn y title="＋ محادثة" onPress={() => { setMode("new"); loadPeople(); }} style={{ flex: 1 }} />
              <Btn outline title="＋ جروب" onPress={() => { setMode("group"); loadPeople(); }} style={{ flex: 1 }} />
            </View>
            <Card style={{ paddingVertical: 4 }}>
              {mine.map((r) => <Row key={r.id} r={r} />)}
              {rooms && !mine.length && <T style={{ color: C.mid, padding: 10 }}>لا توجد محادثات بعد — ابدأ محادثة.</T>}
            </Card>
            {oth.length > 0 && (
              <>
                <Chip label={`👁 محادثات الآخرين (${oth.length})`} on={others} onPress={() => setOthers(!others)} />
                {others && <Card style={{ paddingVertical: 4 }}>{oth.map((r) => <Row key={r.id} r={r} />)}</Card>}
              </>
            )}
            <T style={{ color: C.mid, fontSize: 11.5, textAlign: "center" }}>المحادثات داخل الشركة للعمل، والإدارة يمكنها الاطلاع عليها.</T>
          </>
        )}
        {mode !== "list" && (
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T b>{mode === "new" ? "محادثة مع…" : "جروب جديد"}</T>
              <Pressable onPress={() => { setMode("list"); setPick([]); }}><T style={{ color: C.mid }}>رجوع</T></Pressable>
            </View>
            {mode === "group" && <Input value={title} onChangeText={setTitle} placeholder="اسم الجروب" />}
            <Input value={q} onChangeText={setQ} placeholder="🔍 ابحث بالاسم أو الوظيفة" />
            {shown.map((p) => {
              const on = pick.includes(p.id);
              return (
                <Pressable key={p.id} onPress={() => (mode === "new" ? openDm(p.id) : setPick(on ? pick.filter((x) => x !== p.id) : [...pick, p.id]))}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.border }}>
                  {mode === "group" && <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? C.green : C.mid} />}
                  <View style={{ flex: 1 }}><T b>{p.name}</T>{!!p.job && <T style={{ color: C.mid, fontSize: 12 }}>{p.job}</T>}</View>
                </Pressable>
              );
            })}
            {mode === "group" && <Btn y title={`✓ اعمل الجروب (${pick.length})`} disabled={!pick.length || title.trim().length < 2} onPress={makeGroup} />}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
