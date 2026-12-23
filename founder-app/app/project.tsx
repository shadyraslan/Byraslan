import { useCallback, useMemo, useState } from "react";
import { Image, Linking, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { sb } from "@/lib/supabase";
import { Badge, Btn, Card, Chip, Err, Head, Input, Ok, T } from "@/lib/ui";
import { C } from "@/lib/theme";
import { DST, ROLE, daysBetween, dm, dt, left, pace, timeUsed, today } from "@/lib/pm";

type Prj = { id: number; name: string; goal: string | null; dept: string | null; status: string; starts: string | null; due: string | null; created_at: string };
type Del = { id: number; phase_id: number | null; title: string; details: string | null; assignee: string | null; due: string | null; status: string; priority: string | null; created_at: string };
type Tsk = { id: number; deliverable_id: number | null; title: string; assignee: string | null; due: string | null; done_at: string | null };
type Ph = { id: number; name: string; starts: string | null; due: string | null };
type Ms = { id: number; title: string; due: string | null; reached_at: string | null };
type Sub = { id: number; deliverable_id: number; by: string; note: string | null; files: string[] | null; link: string | null; at: string; decision: string | null; reply: string | null };
type Mem = { user_id: string; role: string };

const err = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");

/** صفحة المشروع: الخط الزمني (جانت) + المهام + الفريق، والمخرج يتفتح يبدأ/يسلّم/يتقبل */
export default function Project() {
  const ins = useSafeAreaInsets();
  const { id: sid, item } = useLocalSearchParams<{ id: string; item?: string }>();
  const id = Number(sid);
  const [p, setP] = useState<Prj | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [me, setMe] = useState("");
  const [dels, setDels] = useState<Del[]>([]);
  const [tasks, setTasks] = useState<Tsk[]>([]);
  const [phases, setPhases] = useState<Ph[]>([]);
  const [ms, setMs] = useState<Ms[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [mem, setMem] = useState<Mem[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"time" | "tasks" | "team">("time");
  const [open, setOpen] = useState<number | null>(item ? Number(item) : null);
  const [e, setE] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data: u } = await sb.auth.getUser(); setMe(u.user?.id ?? "");
    const [pr, rl, m, d, t, ph, mst] = await Promise.all([
      sb.from("projects").select("id,name,goal,dept,status,starts,due,created_at").eq("id", id).maybeSingle(),
      sb.rpc("proj_role", { p: id }),
      sb.from("project_members").select("user_id,role").eq("project_id", id).is("removed_at", null),
      sb.from("project_deliverables").select("id,phase_id,title,details,assignee,due,status,priority,created_at").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
      sb.from("project_tasks").select("id,deliverable_id,title,assignee,due,done_at").eq("project_id", id).is("removed_at", null).order("id"),
      sb.from("project_phases").select("id,name,starts,due").eq("project_id", id).is("removed_at", null).order("sort").order("id"),
      sb.from("project_milestones").select("id,title,due,reached_at").eq("project_id", id).is("removed_at", null).order("due"),
    ]);
    if (pr.error || !pr.data) return setE(err(pr.error) || "المشروع غير متاح لك");
    const D = (d.data ?? []) as Del[];
    const S = D.length ? ((await sb.from("project_submissions").select("id,deliverable_id,by,note,files,link,at,decision,reply").in("deliverable_id", D.map((x) => x.id)).order("id")).data ?? []) as Sub[] : [];
    const M = (m.data ?? []) as Mem[];
    const ids = [...new Set([...M.map((x) => x.user_id), ...D.map((x) => x.assignee), ...S.map((x) => x.by)].filter(Boolean) as string[])];
    const { data: pp } = ids.length ? await sb.from("profiles").select("id,name").in("id", ids) : { data: [] };
    setNames(Object.fromEntries(((pp ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])));
    setP(pr.data as Prj); setRole(rl.data as string | null); setMem(M); setDels(D); setTasks((t.data ?? []) as Tsk[]); setPhases((ph.data ?? []) as Ph[]); setMs((mst.data ?? []) as Ms[]); setSubs(S); setE(null);
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const done = dels.filter((d) => d.status === "accepted").length;
  const progress = dels.length ? Math.round((done / dels.length) * 100) : 0;
  const used = timeUsed(p?.starts ?? p?.created_at, p?.due);
  const pc = p?.status === "active" ? pace(progress, used) : null;
  const l = left(p?.due);
  const mgr = role === "manager";
  const nm = (u?: string | null) => (u ? names[u] ?? "—" : "بدون مسؤول");

  // نطاق الخط الزمني
  const span = useMemo(() => {
    const ds = [dt(p?.starts) ?? dt(p?.created_at), dt(p?.due), ...dels.map((d) => dt(d.due)), ...dels.map((d) => dt(d.created_at)), ...phases.flatMap((x) => [dt(x.starts), dt(x.due)]), ...ms.map((x) => dt(x.due)), today()].filter(Boolean) as Date[];
    const a = new Date(Math.min(...ds.map((x) => x.getTime()))), b = new Date(Math.max(...ds.map((x) => x.getTime())));
    return { a, b, n: Math.max(1, daysBetween(a, b)) };
  }, [p, dels, phases, ms]);
  const pos = (d: Date | null) => (d ? Math.max(0, Math.min(100, (daysBetween(span.a, d) / span.n) * 100)) : 0);

  const Bar = ({ from, to, color, label, sub, onPress, faded }: { from: Date | null; to: Date | null; color: string; label: string; sub?: string; onPress?: () => void; faded?: boolean }) => {
    const s = pos(from), e2 = Math.max(pos(to), s + 2);
    return (
      <Pressable onPress={onPress} style={{ gap: 3, paddingVertical: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T style={{ fontSize: 13, flex: 1 }} numberOfLines={1}>{label}</T>
          {!!sub && <T style={{ fontSize: 11.5, color: C.mid }}>{sub}</T>}
        </View>
        <View style={{ height: 12, backgroundColor: C.bg, borderRadius: 6 }}>
          <View style={{ position: "absolute", start: `${s}%`, width: `${e2 - s}%`, top: 0, bottom: 0, borderRadius: 6, backgroundColor: color, opacity: faded ? 0.45 : 1 }} />
          <View style={{ position: "absolute", start: `${pos(today())}%`, top: -3, bottom: -3, width: 2, backgroundColor: C.red }} />
        </View>
      </Pressable>
    );
  };

  if (e && !p) return <View style={{ flex: 1 }}><Head title="مشروع" /><View style={{ padding: 18 }}><Err t={e} /></View></View>;
  if (!p) return <View style={{ flex: 1 }}><Head title="مشروع" /><T style={{ padding: 18, color: C.mid }}>جارٍ التحميل…</T></View>;
  const od = dels.find((d) => d.id === open);

  return (
    <View style={{ flex: 1 }}>
      <Head title={p.name} sub={[p.dept, role && ROLE[role]].filter(Boolean).join(" · ")} right={<Pressable onPress={() => router.push({ pathname: "/project-team", params: { id: String(p.id), name: p.name } })} style={{ backgroundColor: C.y, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}><T b style={{ color: C.black, fontSize: 13 }}>الفريق والمراحل</T></Pressable>} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 + ins.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Card style={{ backgroundColor: C.card, borderColor: C.card }}>
          {!!p.goal && <T style={{ color: "#ddd" }}>🎯 {p.goal}</T>}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[[`${progress}%`, "الإنجاز"], [p.status === "done" ? "انتهى" : l.n == null ? "—" : l.late ? `${-l.n}` : `${l.n}`, p.status === "done" ? "" : l.late ? "يوم تأخير" : "يوم متبقٍ"], [`${done}/${dels.length}`, "مخرجات تم قبولها"]].map(([v, t], i) => (
              <View key={i} style={{ flex: 1, backgroundColor: "rgba(255,255,255,.08)", borderRadius: 14, padding: 10 }}>
                <T b style={{ color: i === 1 && l.late && p.status === "active" ? "#ff6b6b" : C.y, fontSize: 22 }}>{v}</T><T style={{ color: "#bbb", fontSize: 12 }}>{t}</T>
              </View>
            ))}
          </View>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,.15)" }}>
            <View style={{ width: `${progress}%`, height: "100%", borderRadius: 5, backgroundColor: C.y }} />
            {used != null && <View style={{ position: "absolute", start: `${used}%`, top: -3, bottom: -3, width: 2, backgroundColor: C.white }} />}
          </View>
          <T style={{ color: "#bbb", fontSize: 12 }}>{dm(p.starts ?? p.created_at)} ← {dm(p.due)}{used != null ? ` · مرّ من الوقت ${used}% (الخط الأبيض)` : ""}</T>
          {pc && <T b style={{ color: pc.c === C.green ? C.y : pc.c === C.red ? C.red : "#BBB" }}>● {pc.t}</T>}
        </Card>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="📅 الخط الزمني" on={tab === "time"} onPress={() => setTab("time")} />
          <Chip label={`🎯 المهام (${dels.length})`} on={tab === "tasks"} onPress={() => setTab("tasks")} />
          <Chip label={`👥 الفريق (${mem.length})`} on={tab === "team"} onPress={() => setTab("team")} />
        </View>

        {tab === "time" && (
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T style={{ fontSize: 12, color: C.mid }}>{dm(span.a.toISOString())}</T>
              <T style={{ fontSize: 12, color: C.red }}>│ اليوم</T>
              <T style={{ fontSize: 12, color: C.mid }}>{dm(span.b.toISOString())}</T>
            </View>
            {(phases.length ? phases : [{ id: 0, name: "", starts: null, due: null }]).map((ph) => {
              const D = dels.filter((d) => (phases.length ? d.phase_id === ph.id : true));
              const D0 = phases.length && ph.id === phases[0].id ? dels.filter((d) => !d.phase_id) : [];
              return (
                <View key={ph.id} style={{ gap: 2, marginTop: 6 }}>
                  {!!ph.name && <Bar from={dt(ph.starts) ?? span.a} to={dt(ph.due) ?? span.b} color={C.ink} label={`▍${ph.name}`} sub={`${dm(ph.starts)} ← ${dm(ph.due)}`} />}
                  {[...D0, ...D].map((d) => (
                    <Bar key={d.id} from={dt(d.created_at)} to={dt(d.due) ?? dt(d.created_at)} color={DST[d.status]?.[1] ?? C.mid} faded={d.status === "accepted"}
                      label={`   ${d.title}`} sub={`${nm(d.assignee)} · ${dm(d.due)}`} onPress={() => setOpen(d.id)} />
                  ))}
                </View>
              );
            })}
            {ms.map((m) => (
              <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                <T style={{ color: m.reached_at ? C.green : left(m.due).late ? C.red : C.ink }}>◆</T>
                <T style={{ flex: 1, fontSize: 13 }}>{m.title}</T><T style={{ fontSize: 12, color: C.mid }}>{m.reached_at ? "تحقق ✓" : dm(m.due)}</T>
              </View>
            ))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
              {Object.entries(DST).map(([k, [t, c]]) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} /><T style={{ fontSize: 11.5 }}>{t}</T></View>)}
            </View>
          </Card>
        )}

        {tab === "tasks" && ["returned", "doing", "todo", "submitted", "accepted"].map((st) => {
          const D = dels.filter((d) => d.status === st); if (!D.length) return null;
          return (
            <View key={st} style={{ gap: 8 }}>
              <T b style={{ color: DST[st][1] }}>{DST[st][0]} ({D.length})</T>
              {D.map((d) => {
                const lf = left(d.due); const nT = tasks.filter((t) => t.deliverable_id === d.id); const nd = nT.filter((t) => t.done_at).length;
                return (
                  <Pressable key={d.id} onPress={() => setOpen(d.id)}>
                    <Card style={d.assignee === me ? { borderColor: C.y, borderWidth: 2 } : undefined}>
                      <T b>{d.title}</T>
                      <T style={{ color: C.mid, fontSize: 12.5 }}>{nm(d.assignee)}{d.assignee === me ? " (أنت)" : ""} · {d.status === "accepted" ? "تم ✓" : lf.t}{nT.length ? ` · خطوات ${nd}/${nT.length}` : ""}</T>
                      {lf.late && d.status !== "accepted" && <Badge kind="bad" t="متأخر" />}
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        {tab === "team" && mem.map((m) => {
          const D = dels.filter((d) => d.assignee === m.user_id); const lt = D.filter((d) => d.status !== "accepted" && left(d.due).late).length;
          return (
            <Card key={m.user_id}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T b>{nm(m.user_id)}{m.user_id === me ? " (أنت)" : ""}</T><Badge kind="y" t={ROLE[m.role] ?? m.role} />
              </View>
              <T style={{ color: C.mid, fontSize: 12.5 }}>{D.length} مخرج · تم قبول {D.filter((d) => d.status === "accepted").length}{D.filter((d) => d.status === "submitted").length ? ` · ${D.filter((d) => d.status === "submitted").length} في انتظار المراجعة` : ""}</T>
              {lt > 0 && <Badge kind="bad" t={`${lt} متأخر`} />}
            </Card>
          );
        })}
      </ScrollView>

      <Modal visible={!!od} animationType="slide" transparent onRequestClose={() => setOpen(null)}>
        {od && <DelSheet d={od} me={me} mgr={mgr} project={id} nm={nm} tasks={tasks.filter((t) => t.deliverable_id === od.id)} subs={subs.filter((s) => s.deliverable_id === od.id)}
          onClose={() => setOpen(null)} reload={load} />}
      </Modal>
    </View>
  );
}

/** المخرج: التفاصيل والخطوات، والمسؤول يبدأ ويسلّم (بصورة أو لينك)، والمدير يقبل أو يرجّع */
function DelSheet({ d, me, mgr, project, nm, tasks, subs, onClose, reload }: { d: Del; me: string; mgr: boolean; project: number; nm: (u?: string | null) => string; tasks: Tsk[]; subs: Sub[]; onClose: () => void; reload: () => Promise<void> }) {
  const ins = useSafeAreaInsets();
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [step, setStep] = useState("");
  const [busy, setBusy] = useState(false);
  const [e, setE] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const mine = d.assignee === me;
  const last = subs[subs.length - 1];
  const lf = left(d.due);

  const run = async (f: () => PromiseLike<{ error: { message?: string } | null }>, msg: string) => {
    setE(null); setOk(null); setBusy(true);
    const { error } = await f(); setBusy(false);
    if (error) return setE(err(error));
    setOk(msg); setNote(""); setLink(""); setPhotos([]); await reload();
  };
  const snap = async (cam: boolean) => {
    const p = cam ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return setE("اسمح للتطبيق بالكاميرا أو الصور");
    const r = cam ? await ImagePicker.launchCameraAsync({ quality: 0.5 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.5, allowsMultipleSelection: true, mediaTypes: ["images"] });
    if (!r.canceled) setPhotos([...photos, ...r.assets.map((a) => a.uri)]);
  };
  const submit = () => run(async () => {
    if (note.trim().length < 3 && !link && !photos.length) return { error: { message: "اكتب ما الذي عملته أو أضف صورة أو لينك" } };
    const files: string[] = [];
    for (const u of photos) {
      const path = `${project}/${Date.now()}-${files.length}.jpg`;
      const bytes = await (await fetch(u)).arrayBuffer();
      const { error } = await sb.storage.from("projects").upload(path, bytes, { contentType: "image/jpeg" });
      if (error) return { error };
      files.push(path);
    }
    return sb.rpc("deliverable_submit", { p_id: d.id, p_note: note.trim(), p_files: files, p_link: link.trim() || null });
  }, "تم التسليم ✓ — وصل إشعار لمدير المشروع");
  const openFile = async (path: string) => { const { data } = await sb.storage.from("projects").createSignedUrl(path, 3600); if (data?.signedUrl) Linking.openURL(data.signedUrl); };

  return (
    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,.45)", justifyContent: "flex-end" }}>
      <View style={{ backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "92%" }}>
        <View style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 10 }}>
          <T b style={{ flex: 1, fontSize: 17 }}>{d.title}</T>
          <Pressable onPress={onClose}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 30 + ins.bottom }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <Badge kind={d.status === "accepted" ? "ok" : d.status === "returned" ? "bad" : d.status === "submitted" ? "wait" : "y"} t={DST[d.status]?.[0] ?? d.status} />
            <Badge kind={lf.late && d.status !== "accepted" ? "bad" : "y"} t={d.status === "accepted" ? `الموعد ${dm(d.due)}` : `${lf.t} (${dm(d.due)})`} />
          </View>
          <T>المسؤول: <T b>{nm(d.assignee)}</T></T>
          {!!d.details && <Card><T style={{ lineHeight: 24 }}>{d.details}</T></Card>}
          <Ok t={ok} /><Err t={e} />

          <Card>
            <T b>الخطوات</T>
            {tasks.map((t) => (
              <Pressable key={t.id} disabled={!(mine || mgr)} onPress={() => run(() => sb.rpc("task_done", { p_id: t.id, p_done: !t.done_at }), t.done_at ? "أُعيدت الخطوة" : "تمت الخطوة ✓")}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}>
                <Ionicons name={t.done_at ? "checkbox" : "square-outline"} size={22} color={t.done_at ? C.green : C.mid} />
                <T style={{ flex: 1, textDecorationLine: t.done_at ? "line-through" : "none", color: t.done_at ? C.mid : C.ink }}>{t.title}</T>
              </Pressable>
            ))}
            {!tasks.length && <T style={{ color: C.mid }}>لا توجد خطوات.</T>}
            {(mine || mgr) && d.status !== "accepted" && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Input value={step} onChangeText={setStep} placeholder="＋ خطوة جديدة" style={{ flex: 1 }} />
                <Btn title="أضف" disabled={step.trim().length < 2} onPress={() => run(async () => { const r = await sb.rpc("task_save", { p_id: null, p_project: project, p_deliverable: d.id, p_title: step.trim(), p_assignee: d.assignee, p_due: null }); if (!r.error) setStep(""); return r; }, "تمت إضافة الخطوة")} />
              </View>
            )}
          </Card>

          {mine && d.status === "todo" && <Btn y title="▶ بدأت فيه" busy={busy} onPress={() => run(() => sb.rpc("deliverable_start", { p_id: d.id }), "تمام — بدأت ✓")} />}

          {mine && ["todo", "doing", "returned"].includes(d.status) && (
            <Card>
              <T b>📤 سلّم</T>
              {d.status === "returned" && last?.reply && <T style={{ color: C.red }}>ملاحظة المدير: {last.reply}</T>}
              <Input value={note} onChangeText={setNote} placeholder="ما الذي عملته؟" multiline style={{ minHeight: 70, textAlignVertical: "top" }} />
              <Input value={link} onChangeText={setLink} placeholder="لينك (اختياري)" autoCapitalize="none" />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 64, height: 64, borderRadius: 10 }} />)}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Btn outline title="📷 صوّر" onPress={() => snap(true)} style={{ flex: 1 }} />
                <Btn outline title="🖼 من الصور" onPress={() => snap(false)} style={{ flex: 1 }} />
              </View>
              <Btn y title="سلّم" busy={busy} onPress={submit} />
            </Card>
          )}

          {subs.length > 0 && (
            <Card>
              <T b>التسليمات ({subs.length})</T>
              {subs.slice().reverse().map((s) => (
                <View key={s.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8 }}>
                  <T style={{ fontSize: 12.5, color: C.mid }}>{nm(s.by)} · {new Date(s.at).toLocaleDateString("ar-EG")}</T>
                  {!!s.note && <T>{s.note}</T>}
                  {!!s.link && <T style={{ color: C.y }} onPress={() => Linking.openURL(s.link!)}>🔗 {s.link}</T>}
                  {(s.files ?? []).map((f) => <T key={f} style={{ color: C.y }} onPress={() => openFile(f)}>📎 افتح الملف</T>)}
                  {s.decision && <Badge kind={s.decision === "accepted" ? "ok" : "bad"} t={s.decision === "accepted" ? `تم القبول${s.reply ? ` — ${s.reply}` : ""}` : `رجع للتعديل — ${s.reply ?? ""}`} />}
                </View>
              ))}
            </Card>
          )}

          {mgr && last && !last.decision && last.by !== me && (
            <Card style={{ borderColor: C.y, borderWidth: 2 }}>
              <T b>قرارك في التسليم</T>
              <Input value={note} onChangeText={setNote} placeholder="ملاحظتك (إجبارية عند الإرجاع)" multiline />
              <Btn y title="✅ قبول" busy={busy} onPress={() => run(() => sb.rpc("deliverable_decide", { p_sub: last.id, p_accept: true, p_reply: note.trim() || null }), "تم القبول ✅")} />
              <Btn danger title="↩️ إرجاع للتعديل" busy={busy} onPress={() => run(async () => (note.trim().length < 3 ? { error: { message: "اكتب المطلوب تعديله" } } : sb.rpc("deliverable_decide", { p_sub: last.id, p_accept: false, p_reply: note.trim() })), "تم الإرجاع للتعديل")} />
            </Card>
          )}
        </ScrollView>
      </View>
    </View>
  );
}
