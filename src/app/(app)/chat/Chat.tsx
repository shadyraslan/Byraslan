"use client";
import { safeName } from "../projects/kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { parseWhen } from "@/lib/when";

type R = { id: number; kind: string; title: string; mine: boolean; last_at: string; last: string | null; last_by: string | null; last_files: number; unread: number; write: boolean };
type M = { id: number; by: string; name: string | null; body: string | null; deleted: boolean; files: string[]; at: string; reply: { id: number; name: string | null; body: string | null } | null };
type P = { id: string; name: string; job: string | null };
const IC: Record<string, string> = { dm: "👤", group: "👥", loc: "🏪", managers: "💼", all: "📣" };
const when = (s: string) => { const d = new Date(s); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("ar-EG", { day: "numeric", month: "numeric" }); };
const err = (e: { message?: string } | null) => (e?.message ?? "").replace(/^.*?ERROR:\s*/, "");

export default function Chat({ me, start }: { me: string; start: number | null }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rooms, setRooms] = useState<R[]>([]);
  const [cur, setCur] = useState<number | null>(start);
  const [msgs, setMsgs] = useState<M[]>([]);
  const [seen, setSeen] = useState(0);
  const [canWrite, setCanWrite] = useState(true);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<M | null>(null);
  const [added, setAdded] = useState<Record<number, boolean>>({});
  const toTodo = async (m: M) => {
    if (added[m.id] || !m.body) return;
    const w = parseWhen(m.body);
    const t = prompt(w.label ? `المهمة (هتتحط ${w.label})` : "المهمة (من غير ميعاد، تقدر تحدده من «تقويمي ومهامي»)", m.body.replace(/\s+/g, " ").trim().slice(0, 90));
    if (!t) return;
    const { error } = await sb.rpc("todo_save", { p_id: null, p_title: t, p_note: null, p_day: w.day ?? null, p_time: w.time ?? null, p_msg: m.id });
    if (error) return setMsg(err(error));
    setAdded((a) => ({ ...a, [m.id]: true }));
  };
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"" | "new" | "group">("");
  const [people, setPeople] = useState<P[]>([]);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [others, setOthers] = useState(false);
  const [msg, setMsg] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);

  const loadRooms = useCallback(async () => { const { data } = await sb.rpc("chat_my_rooms"); setRooms((data ?? []) as R[]); }, [sb]);
  const loadMsgs = useCallback(async () => {
    if (!cur) return;
    const { data, error } = await sb.rpc("chat_messages_list", { p_room: cur, p_before: null, p_limit: 120 });
    if (error) return setMsg(err(error));
    const d = data as { messages: M[]; seen: number; write: boolean };
    setMsgs(d.messages); setSeen(d.seen); setCanWrite(d.write);
    const mx = d.messages.at(-1)?.id ?? 0;
    if (mx !== lastId.current) { lastId.current = mx; setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 60); }
  }, [sb, cur]);
  useEffect(() => { loadRooms(); const iv = setInterval(() => !document.hidden && loadRooms(), 10000); return () => clearInterval(iv); }, [loadRooms]);
  useEffect(() => { lastId.current = 0; setMsgs([]); loadMsgs(); const iv = setInterval(() => !document.hidden && loadMsgs(), 4000); return () => clearInterval(iv); }, [loadMsgs]);
  useEffect(() => {
    const need = msgs.flatMap((m) => m.files).filter((f) => !urls[f]);
    if (!need.length) return;
    sb.storage.from("chat").createSignedUrls(need, 3600).then(({ data }) => {
      const add: Record<string, string> = {}; (data ?? []).forEach((x) => { if (x.path && x.signedUrl) add[x.path] = x.signedUrl; });
      setUrls((u) => ({ ...u, ...add }));
    });
  }, [msgs, urls, sb]);

  const send = async (files: string[] = []) => {
    if (!cur || (!text.trim() && !files.length)) return;
    const { error } = await sb.rpc("chat_send", { p_room: cur, p_body: text, p_files: files, p_reply: reply?.id ?? null });
    if (error) return setMsg(err(error));
    setText(""); setReply(null); setMsg(""); loadMsgs(); loadRooms();
  };
  const upload = async (f: File | undefined) => {
    if (!f || !cur) return;
    if (f.size > 15 * 1024 * 1024) return setMsg("الملف أكبر من ١٥ ميجا");
    const path = `${cur}/${Date.now()}-${safeName(f.name, 60)}`;
    const { error } = await sb.storage.from("chat").upload(path, f, { contentType: f.type || undefined });
    if (error) return setMsg(err(error));
    send([path]);
  };
  const loadPeople = async () => {
    if (people.length) return;
    const { data } = await sb.from("profiles").select("id,name,job").eq("active", true).is("deleted_at", null).neq("id", me).order("name");
    setPeople((data ?? []) as P[]);
  };
  const shown = people.filter((p) => !q.trim() || p.name.includes(q.trim()) || (p.job ?? "").includes(q.trim())).slice(0, 80);
  const openDm = async (u: string) => { const { data, error } = await sb.rpc("chat_open_dm", { p_user: u }); if (error) return setMsg(err(error)); setMode(""); setQ(""); await loadRooms(); setCur(Number(data)); };
  const makeGroup = async () => { const { data, error } = await sb.rpc("chat_group_save", { p_id: null, p_title: title, p_users: pick }); if (error) return setMsg(err(error)); setMode(""); setPick([]); setTitle(""); await loadRooms(); setCur(Number(data)); };
  const del = async (m: M) => { if (!confirm("حذف الرسالة؟")) return; const { error } = await sb.rpc("chat_delete", { p_id: m.id }); if (error) setMsg(err(error)); loadMsgs(); };

  const room = rooms.find((r) => r.id === cur);
  const mine = rooms.filter((r) => r.mine), oth = rooms.filter((r) => !r.mine);
  const Item = ({ r }: { r: R }) => (
    <button className={`ch-item${r.id === cur ? " on" : ""}`} onClick={() => { setCur(r.id); setMode(""); window.history.replaceState(null, "", `/chat?r=${r.id}`); }}>
      <span className="ch-ic">{IC[r.kind] ?? "💬"}</span>
      <span className="ch-mid"><b>{r.title}</b><small>{r.last ? `${r.kind !== "dm" && r.last_by ? `${r.last_by}: ` : ""}${r.last}` : r.last_files ? "📎 ملف" : "لا توجد رسائل"}</small></span>
      <span className="ch-end"><small>{when(r.last_at)}</small>{r.unread > 0 && r.mine && <i>{r.unread}</i>}</span>
    </button>
  );
  let lastDay = "";
  return (
    <div className="ch">
      <aside className="ch-side">
        <div className="row" style={{ gap: 6, padding: 10 }}>
          <button className="btn pri" style={{ flex: 1 }} onClick={() => { setMode("new"); loadPeople(); }}>＋ محادثة</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => { setMode("group"); loadPeople(); }}>＋ جروب</button>
        </div>
        {mine.map((r) => <Item key={r.id} r={r} />)}
        {oth.length > 0 && <button className="ch-others" onClick={() => setOthers(!others)}>👁 محادثات الآخرين ({oth.length}) {others ? "▴" : "▾"}</button>}
        {others && oth.map((r) => <Item key={r.id} r={r} />)}
        <p className="muted" style={{ fontSize: 11.5, padding: 10 }}>المحادثات داخل الشركة للعمل، والإدارة يمكنها الاطلاع عليها.</p>
      </aside>
      <section className="ch-main">
        {mode ? (
          <div style={{ padding: 16, display: "grid", gap: 8, alignContent: "start", overflow: "auto" }}>
            <div className="row"><b className="sp">{mode === "new" ? "محادثة مع…" : "جروب جديد"}</b><button className="btn" onClick={() => setMode("")}>رجوع</button></div>
            {mode === "group" && <input placeholder="اسم الجروب" value={title} onChange={(e) => setTitle(e.target.value)} />}
            <input placeholder="🔍 ابحث بالاسم أو الوظيفة" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            {shown.map((p) => (
              <button key={p.id} className="ch-item" onClick={() => (mode === "new" ? openDm(p.id) : setPick(pick.includes(p.id) ? pick.filter((x) => x !== p.id) : [...pick, p.id]))}>
                {mode === "group" && <span>{pick.includes(p.id) ? "☑️" : "⬜"}</span>}
                <span className="ch-mid"><b>{p.name}</b>{p.job && <small>{p.job}</small>}</span>
              </button>
            ))}
            {mode === "group" && <button className="btn pri" disabled={!pick.length || title.trim().length < 2} onClick={makeGroup}>✓ اعمل الجروب ({pick.length})</button>}
          </div>
        ) : !room ? (
          <div className="ch-empty">اختر محادثة من القائمة أو ابدأ محادثة جديدة 💬</div>
        ) : (
          <>
            <header className="ch-head"><span className="ch-ic">{IC[room.kind]}</span><b>{room.title}</b></header>
            <div className="ch-msgs">
              {msgs.map((m) => {
                const my = m.by === me; const day = new Date(m.at).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }); const sd = day !== lastDay; lastDay = day;
                return (
                  <div key={m.id}>
                    {sd && <div className="ch-day">{day}</div>}
                    <div className={`ch-b${my ? " me" : ""}`}>
                      {!my && <b className="ch-who">{m.name}</b>}
                      {m.reply && <div className="ch-q"><b>{m.reply.name}</b><span>{m.reply.body ?? "📎 ملف"}</span></div>}
                      {m.files.map((f) => urls[f] ? (/\.(jpe?g|png|webp|gif)$/i.test(f) ? <a key={f} href={urls[f]} target="_blank" rel="noreferrer"><img src={urls[f]} alt="" /></a> : <a key={f} href={urls[f]} target="_blank" rel="noreferrer">📎 {f.split("/").pop()?.replace(/^\d+-/, "")}</a>) : <span key={f}>📎 …</span>)}
                      {m.deleted ? <i className="muted">🚫 رسالة محذوفة</i> : m.body && <div className="ch-t">{m.body}</div>}
                      {!m.deleted && m.body && !added[m.id] && (() => { const w = parseWhen(m.body); return w.label ? <button onClick={() => toTodo(m)} style={{ alignSelf: "flex-start", background: "#FFF6CC", border: 0, borderRadius: 8, padding: "2px 8px", fontSize: 12, cursor: "pointer", fontWeight: 700 }}>📅 {w.label} · اعملها مهمة</button> : null; })()}
                      <div className="ch-meta">{new Date(m.at).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}{my && <span style={{ color: seen >= m.id ? "#34B7F1" : undefined }}> ✓✓</span>}
                        {!m.deleted && <button onClick={() => setReply(m)} title="رد">↩</button>}{!m.deleted && m.body && <button onClick={() => toTodo(m)} title="اعملها مهمة في تقويمي">{added[m.id] ? "✅" : "📌"}</button>}{my && !m.deleted && <button onClick={() => del(m)} title="حذف">🗑</button>}</div>
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>
            {msg && <div className="badmsg" style={{ margin: 8 }}>{msg}</div>}
            {canWrite ? (
              <footer className="ch-foot">
                {reply && <div className="ch-q" style={{ display: "flex", gap: 8 }}><span style={{ flex: 1 }}><b>رد على {reply.name}</b> {reply.body ?? "📎"}</span><button onClick={() => setReply(null)}>✕</button></div>}
                <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                  <label className="btn" style={{ cursor: "pointer" }}>📎<input type="file" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
                  <textarea rows={1} placeholder="اكتب رسالة… (Enter للإرسال)" value={text} onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <button className="btn pri" onClick={() => send()} disabled={!text.trim()}>إرسال</button>
                </div>
              </footer>
            ) : <footer className="ch-foot muted" style={{ textAlign: "center" }}>الكتابة هنا للمديرين فقط</footer>}
          </>
        )}
      </section>
    </div>
  );
}
